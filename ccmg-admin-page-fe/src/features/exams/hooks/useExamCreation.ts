import { useState, useMemo, useEffect, useRef } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { useParams, useNavigate, useLocation } from 'react-router-dom';

import { listQuestionsByCategory, listEssayQuestions, checkBatchExistence } from 'features/questions/api/questionApi';
import {
  createExam,
  getExamById,
  updateExam,
  checkDuplicateName,
  randomMultipleChoiceQuestions,
  listExamsByCategory,
} from 'features/exams/api/examApi';
import { filterQuestionsByTerm } from '../../../utils/stringUtils';
import { parseQuestionsFromDocx } from '../../../utils/docxParser';
import useDebounce from '../../../hooks/useDebounce';
import useSearch from '../../../hooks/useSearch';
import useAppRefresh from '../../../hooks/useAppRefresh';
import { QUERY_KEYS } from '../../../constants/queryKeys';
import { getTopicOptionsByCategory } from '../../questions/constants';
import { getMultipleChoiceExamCompositionRule } from '../constants';
import type { ExamItem, ExamMutationResponse, ExamQuestionItem, ExamSavePayload } from '../types';

import {
  buildQuestionIdKey,
  buildQuestionContentKey,
  dedupeQuestionsByIdAndContent,
  getNextAutoExamName,
  isActiveMultipleChoiceQuestion,
  parseTopicNumber,
  validateMultipleChoiceCompositionOnClient,
} from '../utils/examCreationUtils';

const DEFAULT_EXAM_DURATION_SECONDS = 7200;

const getErrorMessage = (error: unknown, fallback: string) => (
  error instanceof Error ? error.message || fallback : fallback
);

const extractExistingQuestionId = (question: ExamQuestionItem) => {
  const questionId = question.questionId;
  if (questionId && typeof questionId === 'object') {
    return String(questionId._id || questionId.id || '').trim();
  }
  return String(questionId || question.id || '').trim();
};

export const useExamCreation = () => {
  const { id: examId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { invalidate } = useAppRefresh();
  
  const isEditMode = Boolean(examId) && location.pathname.includes('/edit');
  const isViewMode = Boolean(examId) && !isEditMode;

  const [questionType, setQuestionType] = useState('multiple-choice');
  const [category, setCategory] = useState('CO_SO');
  const [name, setName] = useState('');
  const autoNameRef = useRef('');
  const nameRef = useRef('');
  const debouncedName = useDebounce(name, 500);
  const [duration, setDuration] = useState<number>(DEFAULT_EXAM_DURATION_SECONDS);

  const { searchTerm, setSearchTerm, debouncedSearchTerm } = useSearch();
  const [selectedQuestions, setSelectedQuestions] = useState<ExamQuestionItem[]>([]);
  const [poolTopicFilter, setPoolTopicFilter] = useState<string>('all');
  const [nameError, setNameError] = useState('');
  const [isCheckingName, setIsCheckingName] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isRandomizing, setIsRandomizing] = useState(false);
  const [missingQuestions, setMissingQuestions] = useState<string[]>([]);

  const {
    searchTerm: selectedSearchTerm,
    setSearchTerm: setSelectedSearchTerm,
    debouncedSearchTerm: debouncedSelectedSearchTerm,
  } = useSearch();

  const { data: existingExam, isLoading: isLoadingExam } = useQuery<ExamItem>({
    queryKey: ['exam', examId],
    queryFn: async () => {
      const hintCategory = location.state?.category;
      const hintType = location.state?.type;
      return getExamById(examId ?? '', hintCategory, hintType);
    },
    enabled: isEditMode || isViewMode,
    staleTime: 0,
  });

  useEffect(() => {
    if (existingExam) {
      setName(existingExam.name);
      setDuration(existingExam.time || existingExam.durationMinutes || DEFAULT_EXAM_DURATION_SECONDS);
      setCategory(existingExam.category || 'CO_SO');
      setQuestionType(existingExam.type || 'multiple-choice');

      if (Array.isArray(existingExam.questions)) {
        const sortedQuestions = [...existingExam.questions].sort(
          (a, b) => (a.order || 0) - (b.order || 0)
        );
        const mapped = sortedQuestions.map((q) => {
          const extractedId = extractExistingQuestionId(q);
          return { id: extractedId, content: 'Đang tải nội dung...' };
        });
        setSelectedQuestions(dedupeQuestionsByIdAndContent(mapped).uniqueQuestions);
      }
    }
  }, [existingExam]);

  useEffect(() => {
    nameRef.current = name;
  }, [name]);

  useEffect(() => {
    if (isEditMode || isViewMode) return;

    let isActive = true;

    const loadAutoName = async () => {
      try {
        const exams = await listExamsByCategory({ category, type: questionType });
        if (!isActive) return;

        const nextName = getNextAutoExamName(exams, category);
        if (!nextName) return;

        const currentName = nameRef.current.trim();
        const shouldAutoFill = !currentName || currentName === autoNameRef.current;

        if (shouldAutoFill) {
          setName(nextName);
          autoNameRef.current = nextName;
        }
      } catch (error) {
        console.error('Lỗi khi lấy tên bộ đề tự động:', error);
      }
    };

    loadAutoName();

    return () => {
      isActive = false;
    };
  }, [category, questionType, isEditMode, isViewMode]);

  const { data: questions = [], isLoading: isLoadingPool, refetch } = useQuery<ExamQuestionItem[]>({
    queryKey: ['questions', questionType, category],
    queryFn: () => {
      if (questionType === 'essay') {
        return listEssayQuestions(category);
      }
      return listQuestionsByCategory(category);
    },
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (questions.length > 0 && selectedQuestions.length > 0) {
      const needsHydration = selectedQuestions.some(
        (sel) => sel.content === 'Đang tải nội dung...' || !sel.content
      );

      if (needsHydration) {
        setSelectedQuestions((prev) => {
          let hasChanges = false;
          const newQuestions = prev.map((sel) => {
            const found = questions.find((q) => q.id === sel.id);
            if (found && found.content !== sel.content) {
              hasChanges = true;
              return found;
            }
            return sel;
          });
          return hasChanges
            ? dedupeQuestionsByIdAndContent(newQuestions).uniqueQuestions
            : prev;
        });
      }
    }
  }, [questions, selectedQuestions]);

  const availableTopicOptions = useMemo(() => getTopicOptionsByCategory(category), [category]);
  const availableTopicValues = useMemo(
    () => new Set(availableTopicOptions.map((topic) => topic.value)),
    [availableTopicOptions]
  );
  const selectedPoolTopicNumber = Number.isInteger(Number.parseInt(poolTopicFilter, 10))
    ? Number.parseInt(poolTopicFilter, 10)
    : null;

  useEffect(() => {
    setPoolTopicFilter('all');
  }, [questionType, category]);

  const filteredQuestions = useMemo(() => {
    const searchedQuestions = filterQuestionsByTerm(questions, debouncedSearchTerm);
    if (questionType !== 'multiple-choice') {
      return searchedQuestions;
    }

    const activeQuestions = searchedQuestions.filter((question) =>
      isActiveMultipleChoiceQuestion(question)
    );

    const categoryBoundedQuestions = activeQuestions.filter((question) => {
      const topicNumber = parseTopicNumber(question?.topicNumber);
      return topicNumber !== null && availableTopicValues.has(topicNumber);
    });

    if (selectedPoolTopicNumber === null) {
      return categoryBoundedQuestions;
    }

    return categoryBoundedQuestions.filter((question) => {
      const topicNumber = parseTopicNumber(question?.topicNumber);
      return Number.isInteger(topicNumber) && topicNumber === selectedPoolTopicNumber;
    });
  }, [questions, debouncedSearchTerm, questionType, selectedPoolTopicNumber, availableTopicValues]);

  const filteredSelectedQuestions = useMemo(() => {
    return filterQuestionsByTerm(selectedQuestions, debouncedSelectedSearchTerm);
  }, [selectedQuestions, debouncedSelectedSearchTerm]);

  const selectedIds = useMemo(
    () => new Set(selectedQuestions.map((q) => buildQuestionIdKey(q)).filter(Boolean)),
    [selectedQuestions]
  );
  const selectedContentKeys = useMemo(
    () => new Set(selectedQuestions.map((q) => buildQuestionContentKey(q)).filter(Boolean)),
    [selectedQuestions]
  );

  const toggleSelection = (question: ExamQuestionItem, checked: boolean) => {
    if (isViewMode) return;
    const questionId = buildQuestionIdKey(question);
    const contentKey = buildQuestionContentKey(question);

    if (!checked) {
      setSelectedQuestions((prev) => prev.filter((q) => buildQuestionIdKey(q) !== questionId));
    } else {
      if (questionType === 'multiple-choice' && !isActiveMultipleChoiceQuestion(question)) {
        toast.warning('Chỉ có thể thêm câu hỏi đang ở trạng thái Active vào bộ đề.');
        return;
      }
      if (contentKey && selectedContentKeys.has(contentKey)) {
        toast.warning('Câu hỏi trùng nội dung đã có trong bộ đề.');
        return;
      }
      setSelectedQuestions((prev) => [...prev, question]);
    }
  };

  const handleSelectAll = (checked: boolean) => {
    if (isViewMode) return;
    if (!checked) {
      const filteredIds = new Set(filteredQuestions.map((q) => buildQuestionIdKey(q)).filter(Boolean));
      setSelectedQuestions((prev) => prev.filter((q) => !filteredIds.has(buildQuestionIdKey(q))));
    } else {
      const newSelections = filteredQuestions.filter(
        (q) => !selectedIds.has(buildQuestionIdKey(q))
      );
      const { uniqueQuestions, duplicateByContent } = dedupeQuestionsByIdAndContent([
        ...selectedQuestions,
        ...newSelections,
      ]);
      if (duplicateByContent > 0) {
        toast.info(`Đã bỏ ${duplicateByContent} câu trùng nội dung khi chọn tất cả.`);
      }
      setSelectedQuestions(uniqueQuestions);
    }
  };

  const removeFromSelection = (id: string) =>
    setSelectedQuestions((prev) => prev.filter((q) => buildQuestionIdKey(q) !== String(id).trim()));

  const clearSelection = () => setSelectedQuestions([]);

  const handleRandomSelect = async () => {
    if (questionType !== 'multiple-choice') {
      toast.warning('Random theo công thức chỉ áp dụng cho bộ đề trắc nghiệm.');
      return;
    }

    setIsRandomizing(true);
    try {
      const randomData = await randomMultipleChoiceQuestions(category);
      const randomIds = Array.isArray(randomData?.questionIds) ? randomData.questionIds : [];

      if (randomIds.length === 0) {
        toast.warning('Không có câu hỏi phù hợp để random.');
        return;
      }

      let questionPool = questions;
      if (questionPool.length === 0) {
        const fetched = await refetch();
        questionPool = Array.isArray(fetched?.data) ? fetched.data : [];
      }

      const poolMap = new Map(questionPool.map((q) => [q.id, q]));
      const randomizedQuestions = randomIds.map((id) => poolMap.get(id)).filter((item): item is ExamQuestionItem => Boolean(item));

      if (randomizedQuestions.length !== randomIds.length) {
        throw new Error('Không thể đồng bộ đủ dữ liệu câu hỏi sau khi random. Vui lòng tải lại danh sách.');
      }

      const { uniqueQuestions, duplicateById, duplicateByContent } = dedupeQuestionsByIdAndContent(
        randomizedQuestions
      );
      if (duplicateById > 0 || duplicateByContent > 0 || uniqueQuestions.length !== randomIds.length) {
        throw new Error('Dữ liệu random có câu hỏi trùng ID hoặc trùng nội dung. Vui lòng thử lại.');
      }

      setSelectedQuestions(uniqueQuestions);

      toast.success(
        randomData?.compositionFormula
          ? `Đã random ${randomData.total} câu theo công thức: ${randomData.compositionFormula}.`
          : `Đã random ${randomData.total} câu theo công thức bộ đề.`
      );
    } catch (error: unknown) {
      console.error(error);
      toast.error(getErrorMessage(error, 'Không thể random câu hỏi theo công thức bộ đề.'));
    } finally {
      setIsRandomizing(false);
    }
  };

  const handleTypeChange = (type: string) => {
    if (isEditMode && type !== existingExam?.type) {
      if (!window.confirm('Thay đổi loại câu hỏi sẽ xóa các câu đã chọn. Bạn có chắc không?')) return;
    }
    setQuestionType(type);
    setSelectedQuestions([]);
    setSearchTerm('');
  };

  const handleCategoryChange = (cat: string) => {
    if (isEditMode && cat !== existingExam?.category) {
      if (!window.confirm('Thay đổi lĩnh vực sẽ xóa các câu đã chọn. Bạn có chắc không?')) return;
    }
    setCategory(cat);
    setSelectedQuestions([]);
    setSearchTerm('');
    setPoolTopicFilter('all');
  };

  const handleImportDocx = async (file: File) => {
    setIsImporting(true);
    try {
      const contents = await parseQuestionsFromDocx(file);
      if (contents.length === 0) {
        toast.warning('Không tìm thấy nội dung câu hỏi hợp lệ trong file.');
        return false;
      }

      const { found, missing } = await checkBatchExistence(contents, category);

      if (missing.length > 0) {
        setMissingQuestions(missing);
        return false;
      }

      if (found.length === 0) {
        toast.warning('Không tìm thấy dữ liệu khớp nào.');
        return false;
      }

      const activeFound = found.filter((question: ExamQuestionItem) => isActiveMultipleChoiceQuestion(question));
      const skippedInactiveCount = found.length - activeFound.length;
      if (activeFound.length === 0) {
        toast.warning('Các câu hỏi khớp trong file đang ở trạng thái inactive/outDate, không thể thêm vào bộ đề.');
        return false;
      }

      const { uniqueQuestions, duplicateById, duplicateByContent } = dedupeQuestionsByIdAndContent([
        ...selectedQuestions,
        ...activeFound,
      ]);
      const addedCount = uniqueQuestions.length - selectedQuestions.length;
      const removedDuplicateCount = duplicateById + duplicateByContent;

      if (addedCount > 0) {
        toast.success(`Đã thêm ${addedCount} câu hỏi từ file.`);
        if (removedDuplicateCount > 0) {
          toast.info(`Đã bỏ ${removedDuplicateCount} câu trùng ID hoặc trùng nội dung.`);
        }
      } else {
        toast.info('Tất cả câu hỏi trong file đã có trong danh sách chọn.');
      }
      if (skippedInactiveCount > 0) {
        toast.info(`Đã bỏ qua ${skippedInactiveCount} câu hỏi đang ở trạng thái inactive/outDate.`);
      }

      setSelectedQuestions(uniqueQuestions);
    } catch (error) {
      console.error(error);
      toast.error('Lỗi khi xử lý file DOCX.');
    } finally {
      setIsImporting(false);
    }
    return false;
  };

  const mutation = useMutation({
    mutationFn: (payload: ExamSavePayload) => (isEditMode ? updateExam(payload) : createExam(payload)),
    onSuccess: (response: ExamMutationResponse) => {
      if (response?.queued) {
        const fallbackMessage = isEditMode
          ? 'Đã gửi request duyệt cập nhật bộ đề.'
          : 'Đã gửi request duyệt tạo bộ đề.';
        toast.info(response.message || fallbackMessage);
        invalidate([QUERY_KEYS.APPROVAL_REQUESTS]);
      } else {
        toast.success(isEditMode ? `Đã cập nhật bộ đề "${name}"` : `Đã tạo bộ đề "${name}"`);
      }
      invalidate(QUERY_KEYS.EXAMS);
      navigate('/exams');
    },
    onError: (error: unknown) => {
      console.error(error);
      toast.error(getErrorMessage(error, 'Có lỗi xảy ra'));
    },
  });

  useEffect(() => {
    const checkName = async () => {
      if (!debouncedName.trim()) return;
      if (isEditMode && debouncedName.trim() === existingExam?.name) return;

      setIsCheckingName(true);
      try {
        const result = await checkDuplicateName(debouncedName, category, questionType, examId);
        if (result.exists) {
          setNameError('Tên bộ đề đã tồn tại trong hệ thống.');
        } else {
          setNameError('');
        }
      } catch (error) {
        console.error('Lỗi check trùng tên:', error);
      } finally {
        setIsCheckingName(false);
      }
    };

    checkName();
  }, [debouncedName, category, questionType, isEditMode, existingExam, examId]);

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setName(e.target.value);
    if (nameError) setNameError('');
  };

  const handleSave = async () => {
    if (!name.trim()) return toast.warning('Vui lòng nhập tên bộ đề');
    if (selectedQuestions.length === 0) return toast.warning('Vui lòng chọn câu hỏi');

    const {
      uniqueQuestions: normalizedSelectedQuestions,
      duplicateById,
      duplicateByContent,
    } = dedupeQuestionsByIdAndContent(selectedQuestions);
    if (duplicateById > 0 || duplicateByContent > 0) {
      setSelectedQuestions(normalizedSelectedQuestions);
      return toast.warning('Danh sách đã chọn có câu trùng ID hoặc trùng nội dung. Hệ thống đã tự loại bỏ câu trùng.');
    }

    if (isCheckingName) return toast.warning('Đang kiểm tra tên bộ đề, vui lòng đợi...');

    const compositionRule = getMultipleChoiceExamCompositionRule(category);
    const targetLimit = Number(compositionRule?.total) || 40;
    if (questionType === 'multiple-choice') {
      const invalidStatusCount = normalizedSelectedQuestions.filter(
        (question) => !isActiveMultipleChoiceQuestion(question)
      ).length;
      if (invalidStatusCount > 0) {
        return toast.warning(
          `Danh sách đã chọn có ${invalidStatusCount} câu hỏi đang inactive/outDate. Vui lòng thay thế bằng câu hỏi Active.`
        );
      }

      const invalidTopicCount = normalizedSelectedQuestions.filter((question) => {
        const topicNumber = parseTopicNumber(question?.topicNumber);
        return topicNumber === null || !availableTopicValues.has(topicNumber);
      }).length;

      if (invalidTopicCount > 0) {
        return toast.warning(
          `Danh sách đã chọn có ${invalidTopicCount} câu hỏi không đúng chuyên đề của khối ${
            category === 'CO_SO' ? 'Cơ sở (1-12)' : 'Chuyên môn (13-14)'
          }.`
        );
      }
    }

    if (questionType === 'multiple-choice' && normalizedSelectedQuestions.length !== targetLimit) {
      return toast.warning(
        `Bộ đề trắc nghiệm ${category === 'CO_SO' ? 'Cơ sở' : 'Chuyên môn'} yêu cầu đúng ${targetLimit} câu hỏi (Hiện tại: ${
          normalizedSelectedQuestions.length
        })`
      );
    }

    if (questionType === 'multiple-choice') {
      const compositionValidation = validateMultipleChoiceCompositionOnClient(
        category,
        normalizedSelectedQuestions
      );
      if (!compositionValidation.valid) {
        return toast.warning(compositionValidation.message || 'Bộ đề chưa đạt công thức phân bổ chuyên đề.');
      }
    }

    setIsCheckingName(true);
    try {
      const shouldCheck = !isEditMode || name.trim() !== existingExam?.name;
      if (shouldCheck) {
        const result = await checkDuplicateName(name, category, questionType, examId);
        if (result.exists) {
          const msg = 'Tên bộ đề đã tồn tại. Vui lòng chọn tên khác.';
          setNameError(msg);
          toast.error(msg);
          return;
        }
      }
    } catch (error) {
      console.error(error);
      toast.error('Không thể kiểm tra tên bộ đề. Vui lòng thử lại.');
      return;
    } finally {
      setIsCheckingName(false);
    }

    const payload = {
      id: examId,
      category,
      name: name.trim(),
      time: Number(duration),
      questions: normalizedSelectedQuestions.map((q, idx) => ({ order: idx + 1, questionId: q.id })),
      type: questionType,
    };
    mutation.mutate(payload);
  };

  const randomButtonLabel = getMultipleChoiceExamCompositionRule(category)?.randomLabel || 'Random theo công thức bộ đề';

  return {
    isEditMode,
    isViewMode,
    isLoadingExam,
    questionType,
    category,
    name,
    duration,
    searchTerm,
    setSearchTerm,
    selectedQuestions,
    poolTopicFilter,
    setPoolTopicFilter,
    nameError,
    isCheckingName,
    isImporting,
    isRandomizing,
    missingQuestions,
    setMissingQuestions,
    selectedSearchTerm,
    setSelectedSearchTerm,
    questions,
    isLoadingPool,
    refetch,
    filteredQuestions,
    filteredSelectedQuestions,
    selectedIds,
    availableTopicOptions,
    randomButtonLabel,
    handleTypeChange,
    handleCategoryChange,
    handleNameChange,
    setDuration,
    handleSave,
    toggleSelection,
    handleSelectAll,
    removeFromSelection,
    clearSelection,
    handleRandomSelect,
    handleImportDocx,
    isSubmitting: mutation.isPending,
  };
};
