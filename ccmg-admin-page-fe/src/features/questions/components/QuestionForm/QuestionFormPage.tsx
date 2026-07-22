import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import useAppRefresh from '../../../../hooks/useAppRefresh';
import { QUERY_KEYS } from '../../../../constants/queryKeys';
import RouteLoading from '../../../../components/common/RouteLoading';
import QuestionForm from './QuestionForm';
import useQuestionState from '../../../../hooks/useQuestionState';
import {
  createOrUpdateQuestion,
  getQuestionById,
  getQuestionExamHistoryUsage,
  syncQuestionExamHistories,
} from 'features/questions/api/questionApi';

type QuestionCacheItem = {
  id?: string | number;
  type?: string;
  category?: string;
  [key: string]: unknown;
};

type QuestionPageCache = {
  items?: QuestionCacheItem[];
  [key: string]: unknown;
};

type SaveHelpers = {
  setError?: (path: string, error: { type: string; message: string }) => void;
  resetForm?: () => void;
};

type ValidationDetail = {
  path?: string;
  message?: string;
};

type RequestError = Error & {
  details?: ValidationDetail[];
};

type SaveQuestionResult = QuestionCacheItem & {
  queued?: boolean;
  message?: string;
};

type LocationState = {
  category?: string;
  type?: string;
  returnTo?: string;
};

const normalizeQuestionId = (value: unknown): string => String(value || '').trim();

const getResponsePayload = <T,>(response: T | { data?: T } | null | undefined): T | null => {
  // Một số service trả trực tiếp payload, một số trả trong data nên cần đọc thống nhất.
  if (!response) return null;
  if (typeof response === 'object' && 'data' in response) {
    return (response as { data?: T }).data || (response as T);
  }
  return response as T;
};

const updateQuestionCacheList = (
  currentItems: QuestionCacheItem[],
  nextQuestion: QuestionCacheItem,
  shouldKeepQuestion = true,
  prependWhenMissing = false,
) => {
  const nextQuestionId = normalizeQuestionId(nextQuestion.id);
  if (!nextQuestionId) return currentItems;

  const existingIndex = currentItems.findIndex((item) => normalizeQuestionId(item.id) === nextQuestionId);

  if (!shouldKeepQuestion) {
    return existingIndex >= 0
      ? currentItems.filter((item) => normalizeQuestionId(item.id) !== nextQuestionId)
      : currentItems;
  }

  if (existingIndex >= 0) {
    return currentItems.map((item, index) => (
      index === existingIndex ? { ...item, ...nextQuestion } : item
    ));
  }

  return prependWhenMissing
    ? [nextQuestion, ...currentItems]
    : [...currentItems, nextQuestion];
};

const QuestionFormPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { id: questionId } = useParams();
  const isEditing = Boolean(questionId);
  const queryClient = useQueryClient();
  const locationState = (location.state || {}) as LocationState;

  const {
    state: { draft },
    dispatch,
  } = useQuestionState();

  const { invalidate } = useAppRefresh();
  const [isSaving, setSaving] = useState(false);
  const [isSyncingExamHistories, setIsSyncingExamHistories] = useState(false);

  const returnToQuestionsPath = React.useMemo(() => {
    const stateReturnTo = String(locationState.returnTo || '').trim();
    if (stateReturnTo.startsWith('/questions')) return stateReturnTo;
    return `/questions${location.search || ''}`;
  }, [location.search, locationState.returnTo]);

  const refreshQuestionListQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.QUESTIONS], refetchType: 'all' }),
      queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.ESSAYS], refetchType: 'all' }),
    ]);
  };

  const mergeQuestionIntoCache = (nextQuestion: QuestionCacheItem | null | undefined) => {
    const normalizedId = normalizeQuestionId(nextQuestion?.id);
    if (!normalizedId || !nextQuestion) return;

    const normalizedType = String(nextQuestion.type || '').trim().toLowerCase();
    const normalizedCategory = String(nextQuestion.category || '').trim().toUpperCase();

    if (normalizedType === 'essay') {
      queryClient.setQueryData<QuestionCacheItem[]>([QUERY_KEYS.ESSAYS], (previous = []) => (
        updateQuestionCacheList(Array.isArray(previous) ? previous : [], nextQuestion, true, true)
      ));
      return;
    }

    ['CO_SO', 'CHUYEN_MON'].forEach((categoryKey) => {
      queryClient.setQueriesData<QuestionCacheItem[] | QuestionPageCache>(
        { queryKey: [QUERY_KEYS.QUESTIONS, categoryKey] },
        (previous) => {
          if (!previous) return previous;

          const shouldKeepQuestion = categoryKey === normalizedCategory;

          if (Array.isArray(previous)) {
            return updateQuestionCacheList(previous, nextQuestion, shouldKeepQuestion);
          }

          if (Array.isArray(previous.items)) {
            return {
              ...previous,
              items: updateQuestionCacheList(previous.items, nextQuestion, shouldKeepQuestion),
            };
          }

          return previous;
        }
      );
    });
  };

  const { data: questionData, isLoading, isError } = useQuery({
    queryKey: [QUERY_KEYS.QUESTION_DETAIL, questionId],
    queryFn: async () => {
      // Khi edit, thử theo hint từ route trước để giảm số lần gọi API không cần thiết.
      if (!questionId) return null;

      const hintCategory = locationState.category;
      const hintType = locationState.type;

      if (hintType === 'essay') {
        const essayQuestion = await getQuestionById(questionId, hintCategory, 'essay').catch(() => null);
        if (essayQuestion) return essayQuestion;
      } else if (hintCategory) {
        const hintedQuestion = await getQuestionById(questionId, hintCategory, 'multiple-choice').catch(() => null);
        if (hintedQuestion) return hintedQuestion;
      }

      const [coSoQuestion, chuyenMonQuestion] = await Promise.all([
        getQuestionById(questionId, 'CO_SO', 'multiple-choice').catch(() => null),
        getQuestionById(questionId, 'CHUYEN_MON', 'multiple-choice').catch(() => null),
      ]);

      if (coSoQuestion) return coSoQuestion;
      if (chuyenMonQuestion) return chuyenMonQuestion;

      const essayQuestion = await getQuestionById(questionId, undefined, 'essay').catch(() => null);
      if (essayQuestion) return essayQuestion;

      throw new Error('Question not found');
    },
    enabled: isEditing,
    refetchOnWindowFocus: false,
    refetchOnMount: 'always',
    staleTime: 0,
  });

  const resolvedQuestionCategory = questionData?.category || locationState.category || '';
  const {
    data: examHistoryUsageResponse,
    isFetching: isExamHistoryUsageLoading,
    refetch: refetchExamHistoryUsage,
  } = useQuery({
    queryKey: [QUERY_KEYS.QUESTION_DETAIL, 'exam-history-usage', questionId, resolvedQuestionCategory],
    queryFn: async () => {
      if (!questionId || !resolvedQuestionCategory) return null;
      return getQuestionExamHistoryUsage(resolvedQuestionCategory, questionId);
    },
    enabled: isEditing && Boolean(questionId) && Boolean(resolvedQuestionCategory),
    refetchOnWindowFocus: false,
    staleTime: 0,
  });

  useEffect(() => {
    // Đổ dữ liệu vào draft sau khi lấy được chi tiết câu hỏi.
    if (questionData) {
      dispatch({ type: 'START_EDIT', payload: questionData });
    }
  }, [questionData, dispatch]);

  useEffect(() => {
    // Điều hướng về danh sách nếu API không tìm thấy câu hỏi cần chỉnh sửa.
    if (isError) {
      toast.error('Không tìm thấy câu hỏi.');
      navigate(returnToQuestionsPath);
    }
  }, [isError, navigate, returnToQuestionsPath]);

  useEffect(() => {
    // Form tạo mới luôn bắt đầu từ draft rỗng.
    if (!isEditing) {
      dispatch({ type: 'RESET_DRAFT' });
    }
  }, [isEditing, dispatch]);

  const handleSave = async (question: QuestionCacheItem, { setError, resetForm }: SaveHelpers = {}) => {
    setSaving(true);
    try {
      const result = (await createOrUpdateQuestion(question)) as SaveQuestionResult;

      if (result?.queued) {
        toast.success(result.message || 'Đã gửi yêu cầu chờ duyệt.');
        await refreshQuestionListQueries();
      } else {
        mergeQuestionIntoCache(result);
        toast.success(isEditing ? 'Đã cập nhật câu hỏi.' : 'Đã tạo câu hỏi mới.');
        await refreshQuestionListQueries();
        if (isEditing && questionId) {
          await invalidate([QUERY_KEYS.QUESTION_DETAIL, questionId]);
        }
      }

      if (isEditing) {
        navigate(returnToQuestionsPath);
      } else {
        if (resetForm) resetForm();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (rawError) {
      const error = rawError as RequestError;
      console.error('Save error:', error);

      // Mapping lỗi validation từ server vào từng field của react-hook-form.
      if (Array.isArray(error.details) && setError) {
        let hasMappedErrors = false;
        error.details.forEach((detail) => {
          if (detail.path && detail.message) {
            setError(detail.path, { type: 'manual', message: detail.message });
            hasMappedErrors = true;
          }
        });

        if (hasMappedErrors) {
          toast.error('Vui lòng kiểm tra lại dữ liệu nhập.');
          return;
        }
      }

      toast.error(error.message || 'Có lỗi xảy ra khi lưu câu hỏi.');
    } finally {
      setSaving(false);
    }
  };

  const handleSyncExamHistories = async () => {
    if (!isEditing || !questionId || !resolvedQuestionCategory) return;

    const usagePayload = getResponsePayload<Record<string, unknown>>(examHistoryUsageResponse);
    if (usagePayload && usagePayload.canSyncExamHistories === false) {
      toast.info('Lịch sử thi đã đồng bộ với câu hỏi hiện tại, không cần cập nhật lại.');
      return;
    }

    setIsSyncingExamHistories(true);
    try {
      const payload = await syncQuestionExamHistories(resolvedQuestionCategory, questionId);
      if (payload?.queued) {
        toast.success(payload.message || 'Đã gửi yêu cầu đồng bộ lịch sử thi, chờ duyệt.');
        return;
      }

      const result = getResponsePayload<Record<string, unknown>>(payload) || {};
      const updatedAnswers = Number(result.updatedAnswers || 0);
      const matchedAnswers = Number(result.matchedAnswers || 0);
      toast.success(
        `Đã đồng bộ snapshot lịch sử thi (${updatedAnswers}/${matchedAnswers} bản ghi câu trả lời được cập nhật).`
      );
      await refetchExamHistoryUsage();
    } catch (rawError) {
      const error = rawError as Error;
      toast.error(error.message || 'Không thể đồng bộ snapshot vào lịch sử thi.');
    } finally {
      setIsSyncingExamHistories(false);
    }
  };

  const handleCancel = () => {
    // Hủy thao tác sẽ bỏ draft hiện tại và quay lại danh sách câu hỏi.
    dispatch({ type: 'RESET_DRAFT' });
    navigate(returnToQuestionsPath);
  };

  if (isLoading) {
    return <RouteLoading label="Đang tải..." fullPage={false} className="py-5" />;
  }

  return (
    <QuestionForm
      draft={draft}
      isEditing={isEditing}
      onSave={handleSave}
      onCancel={handleCancel}
      isSaving={isSaving}
      examHistoryUsage={getResponsePayload(examHistoryUsageResponse)}
      isExamHistoryUsageLoading={isExamHistoryUsageLoading}
      onSyncExamHistories={handleSyncExamHistories}
      isSyncingExamHistories={isSyncingExamHistories}
    />
  );
};

export default QuestionFormPage;
