// Trang tạo/sửa bộ đề - chọn câu hỏi từ ngân hàng
import React, { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { listQuestionsByCategory, listEssayQuestions, checkBatchExistence } from '../../../services/questionApi';
import {
    createExam,
    getExamById,
    updateExam,
    checkDuplicateName,
    randomMultipleChoiceQuestions,
    listExamsByCategory
} from '../../../services/examApi';
import EditModeBadge from '../../../components/common/EditModeBadge';
import { filterQuestionsByTerm, normalizeQuestionContent } from '../../../utils/stringUtils';
import { parseQuestionsFromDocx } from '../../../utils/docxParser';
import ImportErrorModal from './ImportErrorModal/ImportErrorModal';
import useDebounce from '../../../hooks/useDebounce';
import useSearch from '../../../hooks/useSearch';
import useAppRefresh from '../../../hooks/useAppRefresh';
import { QUERY_KEYS } from '../../../constants/queryKeys';
import {
    FiSearch, FiCheckSquare, FiSquare, FiList, FiClock,
    FiFileText, FiX, FiTrash2, FiShuffle, FiRefreshCw, FiArrowLeft, FiEdit3, FiBook, FiZap, FiAlertCircle, FiUpload
} from 'react-icons/fi';
import SearchInput from '../../../components/common/SearchInput';
import MobileDrawer from '../../../components/common/MobileDrawer';
import MobileFab from '../../../components/common/MobileFab';
import { getTopicOptionsByCategory } from '../../questions/constants';
import { getMultipleChoiceExamCompositionRule } from '../constants';
import './ExamCreationPage.css';

const DEFAULT_EXAM_DURATION_SECONDS = 7200;
const LOADING_CONTENT_KEY = normalizeQuestionContent('Đang tải nội dung...').toLowerCase();

const buildQuestionIdKey = (question) => String(question?.id ?? '').trim();

const buildQuestionContentKey = (question) => {
    const normalized = normalizeQuestionContent(question?.content ?? '');
    if (!normalized) return '';

    const key = normalized.toLowerCase();
    if (key === LOADING_CONTENT_KEY) {
        return '';
    }

    return key;
};

const dedupeQuestionsByIdAndContent = (questions = []) => {
    const seenIds = new Set();
    const seenContents = new Set();
    const uniqueQuestions = [];
    let duplicateById = 0;
    let duplicateByContent = 0;

    for (const question of questions) {
        const idKey = buildQuestionIdKey(question);
        if (!idKey) continue;

        if (seenIds.has(idKey)) {
            duplicateById += 1;
            continue;
        }

        const contentKey = buildQuestionContentKey(question);
        if (contentKey && seenContents.has(contentKey)) {
            duplicateByContent += 1;
            continue;
        }

        seenIds.add(idKey);
        if (contentKey) {
            seenContents.add(contentKey);
        }

        uniqueQuestions.push(question);
    }

    return { uniqueQuestions, duplicateById, duplicateByContent };
};

// Chuẩn hóa chuỗi tên bộ đề để so khớp
const normalizeExamName = (value) => {
    return (value || '')
        .toString()
        .normalize('NFC')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
};

const getAutoNamePrefix = (category) => {
    if (category === 'CHUYEN_MON') return 'đề chuyên môn số ';
    if (category === 'CO_SO') return 'đề cơ sở số ';
    return '';
};

const buildAutoExamName = (category, index) => {
    const labelMap = {
        CO_SO: 'Đề Cơ Sở Số',
        CHUYEN_MON: 'Đề Chuyên Môn Số'
    };
    const label = labelMap[category];
    if (!label || !Number.isFinite(index)) return '';
    return `${label} ${index}`;
};

const parseAutoExamIndex = (name, category) => {
    if (!name) return null;
    const prefix = getAutoNamePrefix(category);
    if (!prefix) return null;

    const normalized = normalizeExamName(name);
    if (!normalized.startsWith(prefix)) return null;

    const suffix = normalized.slice(prefix.length).trim();
    if (!/^\d+$/.test(suffix)) return null;

    return Number(suffix);
};

const getNextAutoExamName = (exams, category) => {
    const list = Array.isArray(exams) ? exams : [];
    let maxIndex = 0;

    for (const exam of list) {
        const currentIndex = parseAutoExamIndex(exam?.name, category);
        if (currentIndex && currentIndex > maxIndex) {
            maxIndex = currentIndex;
        }
    }

    return buildAutoExamName(category, maxIndex + 1);
};

const ACTIVE_QUESTION_STATUS = 'active';

// Trạng thái hợp lệ để dùng trong tạo bộ đề là active.
const isActiveMultipleChoiceQuestion = (question) => (
    String(question?.status || ACTIVE_QUESTION_STATUS).trim() === ACTIVE_QUESTION_STATUS
);

const parseTopicNumber = (value) => {
    const parsed = Number.parseInt(value, 10);
    return Number.isInteger(parsed) ? parsed : null;
};

const validateMultipleChoiceCompositionOnClient = (category, questions = []) => {
    const rule = getMultipleChoiceExamCompositionRule(category);
    if (!rule) {
        return { valid: false, message: 'Danh mục bộ đề không hợp lệ để kiểm tra công thức.' };
    }

    const topicCountMap = new Map();
    for (const question of questions) {
        const topicNumber = parseTopicNumber(question?.topicNumber);
        if (topicNumber === null) {
            return { valid: false, message: 'Danh sách đã chọn có câu hỏi chưa gán chuyên đề.' };
        }
        topicCountMap.set(topicNumber, (topicCountMap.get(topicNumber) || 0) + 1);
    }

    for (const validationRule of rule.validationRules || []) {
        if (validationRule.type === 'min_per_topic') {
            const minPerTopic = Number(validationRule.min) || 0;
            for (const topicNumber of validationRule.topics || []) {
                const currentCount = topicCountMap.get(topicNumber) || 0;
                if (currentCount < minPerTopic) {
                    return {
                        valid: false,
                        message: `Chuyên đề ${topicNumber} cần tối thiểu ${minPerTopic} câu theo công thức bộ đề.`,
                    };
                }
            }
            continue;
        }

        if (validationRule.type === 'min_total_in_topics') {
            const minTotal = Number(validationRule.min) || 0;
            const currentTotal = (validationRule.topics || []).reduce((sum, topicNumber) => (
                sum + (topicCountMap.get(topicNumber) || 0)
            ), 0);
            if (currentTotal < minTotal) {
                return {
                    valid: false,
                    message: `Nhóm chuyên đề ${validationRule.topics.join(', ')} cần tối thiểu ${minTotal} câu theo công thức bộ đề (hiện có ${currentTotal}).`,
                };
            }
            continue;
        }

        if (validationRule.type === 'exact_count_per_topic') {
            for (const [topicKey, expectedCountValue] of Object.entries(validationRule.topicCounts || {})) {
                const topicNumber = Number.parseInt(topicKey, 10);
                const expectedCount = Number(expectedCountValue);
                const currentCount = topicCountMap.get(topicNumber) || 0;
                if (currentCount !== expectedCount) {
                    return {
                        valid: false,
                        message: `Chuyên đề ${topicNumber} cần đúng ${expectedCount} câu theo công thức bộ đề (hiện có ${currentCount}).`,
                    };
                }
            }
        }
    }

    return { valid: true, message: '' };
};

const ExamCreationPage = () => {
    const { id: examId } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const { invalidate } = useAppRefresh();
    const isEditMode = Boolean(examId) && location.pathname.includes('/edit');
    const isViewMode = Boolean(examId) && !isEditMode;

    // State chính
    const [questionType, setQuestionType] = useState('multiple-choice');
    const [category, setCategory] = useState('CO_SO');
    const [name, setName] = useState('');
    const autoNameRef = React.useRef('');
    const nameRef = React.useRef('');
    const debouncedName = useDebounce(name, 500);
    const [duration, setDuration] = useState(DEFAULT_EXAM_DURATION_SECONDS);
    const { searchTerm, setSearchTerm, debouncedSearchTerm } = useSearch();
    const [selectedQuestions, setSelectedQuestions] = useState([]);
    const [poolTopicFilter, setPoolTopicFilter] = useState('all');
    const [nameError, setNameError] = useState('');
    const [isCheckingName, setIsCheckingName] = useState(false);
    const [isImporting, setIsImporting] = useState(false);
    const [isRandomizing, setIsRandomizing] = useState(false);
    const [missingQuestions, setMissingQuestions] = useState([]);
    const fileInputRef = React.useRef(null);
    // State cho mobile drawer
    const [isMobileConfigOpen, setIsMobileConfigOpen] = useState(false);

    // Load bộ đề hiện có khi chỉnh sửa
    const { data: existingExam, isLoading: isLoadingExam } = useQuery({
        queryKey: ['exam', examId],
        queryFn: async () => {
            const hintCategory = location.state?.category;
            const hintType = location.state?.type;
            return getExamById(examId, hintCategory, hintType);
        },
        enabled: isEditMode || isViewMode,
        staleTime: 0,
    });

    // Đổ dữ liệu vào form khi load xong
    useEffect(() => {
        if (existingExam) {
            setName(existingExam.name);
            setDuration(existingExam.time || existingExam.durationMinutes || DEFAULT_EXAM_DURATION_SECONDS); // Tương thích ngược lấy info
            setCategory(existingExam.category || 'CO_SO');
            setQuestionType(existingExam.type || 'multiple-choice');

            if (Array.isArray(existingExam.questions)) {
                // chắc chắn sắp xếp theo thứ tự
                const sortedQuestions = [...existingExam.questions].sort((a, b) => (a.order || 0) - (b.order || 0));
                const mapped = sortedQuestions.map(q => {
                    const extractedId = typeof q === 'object' ? (q.questionId?._id || q.questionId || q.id) : q;
                    return { id: extractedId, content: 'Đang tải nội dung...' };
                });
                setSelectedQuestions(dedupeQuestionsByIdAndContent(mapped).uniqueQuestions);
            }
        }
    }, [existingExam]);

    // Lưu lại tên hiện tại để tránh re-render khi tự điền
    useEffect(() => {
        nameRef.current = name;
    }, [name]);

    // Tự động sinh tên bộ đề theo danh mục + loại đề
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

    // Lấy danh sách câu hỏi từ ngân hàng
    const { data: questions = [], isLoading: isLoadingPool, refetch } = useQuery({
        queryKey: ['questions', questionType, category],
        queryFn: () => {
            if (questionType === 'essay') {
                return listEssayQuestions(category);
            }
            return listQuestionsByCategory(category);
        },
        staleTime: 5 * 60 * 1000,
    });

    // Hydrate nội dung câu hỏi đã chọn
    useEffect(() => {
        if (questions.length > 0 && selectedQuestions.length > 0) {
            const needsHydration = selectedQuestions.some(sel => sel.content === 'Đang tải nội dung...' || !sel.content);

            if (needsHydration) {
                setSelectedQuestions(prev => {
                    let hasChanges = false;
                    const newQuestions = prev.map(sel => {
                        const found = questions.find(q => q.id === sel.id);
                        if (found && found.content !== sel.content) {
                            hasChanges = true;
                            return found;
                        }
                        return sel;
                    });
                    return hasChanges ? dedupeQuestionsByIdAndContent(newQuestions).uniqueQuestions : prev;
                });
            }
        }
    }, [questions, selectedQuestions]);


    // Auto-close mobile drawer on desktop resize to prevent scroll lock
    useEffect(() => {
        const handleResize = () => {
            if (window.innerWidth > 1024 && isMobileConfigOpen) {
                setIsMobileConfigOpen(false);
            }
        };

        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, [isMobileConfigOpen]);

    const {
        searchTerm: selectedSearchTerm,
        setSearchTerm: setSelectedSearchTerm,
        debouncedSearchTerm: debouncedSelectedSearchTerm
    } = useSearch();

    const availableTopicOptions = useMemo(
        () => getTopicOptionsByCategory(category),
        [category]
    );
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

    // Lọc câu hỏi dựa trên tìm kiếm
    const filteredQuestions = useMemo(() => {
        const searchedQuestions = filterQuestionsByTerm(questions, debouncedSearchTerm);
        if (questionType !== 'multiple-choice') {
            return searchedQuestions;
        }

        // Chỉ giữ câu hỏi active để tránh chọn nhầm câu đang inactive/outDate.
        const activeQuestions = searchedQuestions.filter((question) => isActiveMultipleChoiceQuestion(question));

        // Chỉ giữ các câu hỏi đúng ràng buộc chuyên đề theo danh mục bộ đề hiện tại.
        const categoryBoundedQuestions = activeQuestions.filter((question) => {
            const topicNumber = Number.parseInt(question?.topicNumber, 10);
            return Number.isInteger(topicNumber) && availableTopicValues.has(topicNumber);
        });

        if (selectedPoolTopicNumber === null) {
            return categoryBoundedQuestions;
        }

        // Lọc theo chuyên đề cụ thể khi người dùng đã chọn.
        return categoryBoundedQuestions.filter((question) => {
            const topicNumber = Number.parseInt(question?.topicNumber, 10);
            return Number.isInteger(topicNumber) && topicNumber === selectedPoolTopicNumber;
        });
    }, [questions, debouncedSearchTerm, questionType, selectedPoolTopicNumber, availableTopicValues]);

    // Lọc câu hỏi đã chọn dựa trên tìm kiếm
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

    // Toggle chọn/bỏ chọn câu hỏi
    const toggleSelection = (question) => {
        if (isViewMode) return;
        const questionId = buildQuestionIdKey(question);
        const contentKey = buildQuestionContentKey(question);

        if (selectedIds.has(questionId)) {
            setSelectedQuestions(prev => prev.filter(q => buildQuestionIdKey(q) !== questionId));
        } else {
            if (questionType === 'multiple-choice' && !isActiveMultipleChoiceQuestion(question)) {
                toast.warning('Chỉ có thể thêm câu hỏi đang ở trạng thái Active vào bộ đề.');
                return;
            }
            if (contentKey && selectedContentKeys.has(contentKey)) {
                toast.warning('Câu hỏi trùng nội dung đã có trong bộ đề.');
                return;
            }
            setSelectedQuestions(prev => [...prev, question]);
        }
    };

    // Chọn tất cả
    const handleSelectAll = () => {
        if (isViewMode) return;
        if (selectedIds.size === filteredQuestions.length && filteredQuestions.length > 0) {
            const filteredIds = new Set(filteredQuestions.map((q) => buildQuestionIdKey(q)).filter(Boolean));
            setSelectedQuestions(prev => prev.filter(q => !filteredIds.has(buildQuestionIdKey(q))));
        } else {
            const newSelections = filteredQuestions.filter(q => !selectedIds.has(buildQuestionIdKey(q)));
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

    const removeFromSelection = (id) =>
        setSelectedQuestions(prev => prev.filter(q => buildQuestionIdKey(q) !== String(id).trim()));
    const clearSelection = () => setSelectedQuestions([]);

    // Random trắc nghiệm theo công thức phân bổ chuyên đề từ API.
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
            const randomizedQuestions = randomIds.map((id) => poolMap.get(id)).filter(Boolean);

            if (randomizedQuestions.length !== randomIds.length) {
                throw new Error('Không thể đồng bộ đủ dữ liệu câu hỏi sau khi random. Vui lòng tải lại danh sách.');
            }

            const { uniqueQuestions, duplicateById, duplicateByContent } = dedupeQuestionsByIdAndContent(randomizedQuestions);
            if (duplicateById > 0 || duplicateByContent > 0 || uniqueQuestions.length !== randomIds.length) {
                throw new Error('Dữ liệu random có câu hỏi trùng ID hoặc trùng nội dung. Vui lòng thử lại.');
            }

            setSelectedQuestions(uniqueQuestions);

            toast.success(
                randomData?.compositionFormula
                    ? `Đã random ${randomData.total} câu theo công thức: ${randomData.compositionFormula}.`
                    : `Đã random ${randomData.total} câu theo công thức bộ đề.`
            );
        } catch (error) {
            console.error(error);
            toast.error(error.message || 'Không thể random câu hỏi theo công thức bộ đề.');
        } finally {
            setIsRandomizing(false);
        }
    };

    // Đổi loại câu hỏi
    const handleTypeChange = (type) => {
        if (isEditMode && type !== existingExam?.type) {
            if (!window.confirm("Thay đổi loại câu hỏi sẽ xóa các câu đã chọn. Bạn có chắc không?")) return;
        }
        setQuestionType(type);
        setSelectedQuestions([]);
        setSearchTerm('');
    };

    // Đổi lĩnh vực
    const handleCategoryChange = (cat) => {
        if (isEditMode && cat !== existingExam?.category) {
            if (!window.confirm("Thay đổi lĩnh vực sẽ xóa các câu đã chọn. Bạn có chắc không?")) return;
        }
        setCategory(cat);
        setSelectedQuestions([]);
        setSearchTerm('');
        setPoolTopicFilter('all');
    };

    // Xử lý Import DOCX
    const handleImportDocx = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        // Reset value để import lại file cũ nếu muốn
        e.target.value = '';

        setIsImporting(true);
        try {
            // 1. Parse file docx
            const contents = await parseQuestionsFromDocx(file);
            if (contents.length === 0) {
                toast.warning('Không tìm thấy nội dung câu hỏi hợp lệ trong file.');
                return;
            }

            // 2. Check existence in DB
            const { found, missing } = await checkBatchExistence(contents, category);

            // 3. Logic xử lý
            if (missing.length > 0) {
                setMissingQuestions(missing);
                return;
            }

            if (found.length === 0) {
                toast.warning('Không tìm thấy dữ liệu khớp nào.');
                return;
            }

            // Chỉ nhận câu hỏi active khi thêm vào bộ đề từ file.
            const activeFound = found.filter((question) => isActiveMultipleChoiceQuestion(question));
            const skippedInactiveCount = found.length - activeFound.length;
            if (activeFound.length === 0) {
                toast.warning('Các câu hỏi khớp trong file đang ở trạng thái inactive/outDate, không thể thêm vào bộ đề.');
                return;
            }

            // 4. Mọi thứ OK -> Thêm vào selectedQuestions
            // Chuyển đổi format found (từ DB) sang selectedItem format (cần check kỹ)
            // Code mapQuestionFromApi đã trả về đúng format chuẩn.

            // Tính toán số lượng thêm mới dựa trên state hiện tại (để hiển thị toast)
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
    };

    const triggerImport = () => {
        fileInputRef.current?.click();
    };

    // Mutation lưu bộ đề
    const mutation = useMutation({
        mutationFn: (payload) => isEditMode ? updateExam(payload) : createExam(payload),
        onSuccess: (response) => {
            if (response?.queued) {
                const fallbackMessage = isEditMode
                    ? 'Đã gửi request duyệt cập nhật bộ đề.'
                    : 'Đã gửi request duyệt tạo bộ đề.';
                toast.info(response.message || fallbackMessage);
                // Đồng bộ nhanh tab duyệt thay đổi khi thao tác exam đi qua approval queue.
                invalidate([QUERY_KEYS.APPROVAL_REQUESTS]);
            } else {
                toast.success(isEditMode ? `Đã cập nhật bộ đề "${name}"` : `Đã tạo bộ đề "${name}"`);
            }
            invalidate(QUERY_KEYS.EXAMS);
            navigate('/exams');
        },
        onError: (error) => {
            console.error(error);
            toast.error(error.message || 'Có lỗi xảy ra');
        }
    });

    // Kiểm tra tên tự động (Debounce + Context Change)
    useEffect(() => {
        const checkName = async () => {
            if (!debouncedName.trim()) return;
            // Nếu đang edit và tên giống tên cũ
            if (isEditMode && debouncedName.trim() === existingExam?.name) return;

            setIsCheckingName(true);
            try {
                const result = await checkDuplicateName(debouncedName, category, questionType, examId);
                if (result.exists) {
                    setNameError('Tên bộ đề đã tồn tại trong hệ thống.');
                } else {
                    setNameError(''); // Xóa lỗi nếu hợp lệ
                }
            } catch (error) {
                console.error("Lỗi check trùng tên:", error);
            } finally {
                setIsCheckingName(false);
            }
        };

        checkName();
    }, [debouncedName, category, questionType, isEditMode, existingExam, examId]);

    const handleNameChange = (e) => {
        setName(e.target.value);
        if (nameError) setNameError('');
    };

    // Lưu bộ đề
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

        // Ngăn nếu đang kiểm tra
        if (isCheckingName) return toast.warning('Đang kiểm tra tên bộ đề, vui lòng đợi...');

        // Validate số lượng câu hỏi
        const compositionRule = getMultipleChoiceExamCompositionRule(category);
        const targetLimit = Number(compositionRule?.total) || 40;
        if (questionType === 'multiple-choice') {
            // Không cho phép lưu nếu có câu hỏi không còn active trong danh sách đã chọn.
            const invalidStatusCount = normalizedSelectedQuestions.filter((question) => (
                !isActiveMultipleChoiceQuestion(question)
            )).length;
            if (invalidStatusCount > 0) {
                return toast.warning(
                    `Danh sách đã chọn có ${invalidStatusCount} câu hỏi đang inactive/outDate. Vui lòng thay thế bằng câu hỏi Active.`
                );
            }

            // Chỉ cho phép lưu bộ đề khi tất cả câu hỏi nằm đúng dải chuyên đề theo danh mục.
            const invalidTopicCount = normalizedSelectedQuestions.filter((question) => {
                const topicNumber = Number.parseInt(question?.topicNumber, 10);
                return !Number.isInteger(topicNumber) || !availableTopicValues.has(topicNumber);
            }).length;

            if (invalidTopicCount > 0) {
                return toast.warning(
                    `Danh sách đã chọn có ${invalidTopicCount} câu hỏi không đúng chuyên đề của khối ${category === 'CO_SO' ? 'Cơ sở (1-12)' : 'Chuyên môn (13-14)'}.`
                );
            }
        }

        if (questionType === 'multiple-choice' && normalizedSelectedQuestions.length !== targetLimit) {
            return toast.warning(`Bộ đề trắc nghiệm ${category === 'CO_SO' ? 'Cơ sở' : 'Chuyên môn'} yêu cầu đúng ${targetLimit} câu hỏi (Hiện tại: ${normalizedSelectedQuestions.length})`);
        }

        if (questionType === 'multiple-choice') {
            const compositionValidation = validateMultipleChoiceCompositionOnClient(category, normalizedSelectedQuestions);
            if (!compositionValidation.valid) {
                return toast.warning(compositionValidation.message || 'Bộ đề chưa đạt công thức phân bổ chuyên đề.');
            }
        }

        // Kiểm tra trùng lặp lần cuối (ignore debounce)
        setIsCheckingName(true);
        try {
            // Check nếu tên thay đổi hoặc là tạo mới
            const shouldCheck = !isEditMode || name.trim() !== existingExam?.name;
            if (shouldCheck) {
                const result = await checkDuplicateName(name, category, questionType, examId);
                if (result.exists) {
                    const msg = 'Tên bộ đề đã tồn tại. Vui lòng chọn tên khác.';
                    setNameError(msg);
                    toast.error(msg);
                    return; // Stop save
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
            type: questionType
        };
        mutation.mutate(payload);
    };

    const currentCount = selectedQuestions.length;
    const categoryLabel = category === 'CO_SO' ? 'Cơ sở' : 'Chuyên môn';
    const typeLabel = questionType === 'multiple-choice' ? 'Trắc nghiệm' : 'Tự luận';
    const randomButtonLabel = getMultipleChoiceExamCompositionRule(category)?.randomLabel
        || 'Random theo công thức bộ đề';

    if (isLoadingExam) return (
        <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '80vh', flexDirection: 'column', gap: '1rem' }}>
            <div className="spinner-border text-primary" role="status" style={{ width: '3rem', height: '3rem' }}>
                <span className="visually-hidden">Đang tải...</span>
            </div>
            <p className="text-muted fw-bold">Đang tải thông tin bộ đề...</p>
        </div>
    );



    return (
        <div className="exam-page exam-creation-page">
            {/* Header */}
            <div className="exam-header">
                <div className="exam-header-content">
                    <button className="back-btn-simple" onClick={() => navigate('/exams')}>
                        <FiArrowLeft /> Quay lại
                    </button>
                    <div className="exam-title-section mt-2">
                        <h1 className="exam-title">
                            {isViewMode ? 'Chi Tiết Bộ Đề' : (isEditMode ? 'Cập Nhật Bộ Đề' : 'Tạo Bộ Đề Mới')}
                            {isEditMode && <EditModeBadge />}
                        </h1>
                        <p className="exam-subtitle">
                            {isViewMode ? 'Xem thông tin chi tiết và danh sách câu hỏi' : (isEditMode ? 'Chỉnh sửa thông tin và danh sách câu hỏi' : 'Tạo bộ đề từ ngân hàng câu hỏi có sẵn')}
                        </p>
                    </div>

                    {/* Toggle loại và lĩnh vực - Desktop Only */}
                    <div className="exam-toggles desktop-only">
                        {(isEditMode || isViewMode) ? (
                            <div className="d-flex gap-2">
                                <div className="info-chip">
                                    {questionType === 'multiple-choice' ? <FiCheckSquare /> : <FiEdit3 />}
                                    {typeLabel}
                                </div>
                                <div className="info-chip primary">
                                    {category === 'CO_SO' ? <FiBook /> : <FiZap />}
                                    {categoryLabel}
                                </div>
                            </div>
                        ) : (
                            <>
                                <div className="toggle-group type-toggle">
                                    <button
                                        className={`toggle-btn ${questionType === 'multiple-choice' ? 'active' : ''}`}
                                        onClick={() => handleTypeChange('multiple-choice')}
                                    >
                                        <FiCheckSquare /> Trắc nghiệm
                                    </button>
                                    <button
                                        className={`toggle-btn ${questionType === 'essay' ? 'active' : ''}`}
                                        onClick={() => handleTypeChange('essay')}
                                    >
                                        <FiEdit3 /> Tự luận
                                    </button>
                                </div>

                                <div className="toggle-group category-toggle">
                                    <button
                                        className={`toggle-btn ${category === 'CO_SO' ? 'active primary' : ''}`}
                                        onClick={() => handleCategoryChange('CO_SO')}
                                    >
                                        <FiBook /> Cơ sở
                                    </button>
                                    <button
                                        className={`toggle-btn ${category === 'CHUYEN_MON' ? 'active primary' : ''}`}
                                        onClick={() => handleCategoryChange('CHUYEN_MON')}
                                    >
                                        <FiZap /> Chuyên môn
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            </div>

            {/* Mobile FAB to open Config */}
            <MobileFab
                icon={<FiFileText />}
                title={`Đã chọn (${currentCount})`}
                onClick={() => setIsMobileConfigOpen(true)}
                badgeCount={currentCount}
            />

            {/* Mobile Config Drawer */}
            <MobileDrawer
                isOpen={isMobileConfigOpen}
                onClose={() => setIsMobileConfigOpen(false)}
                className="exam-config-drawer"
                title="Cấu hình & Danh sách đã chọn"
            >
                {/* Mobile Toggles (if creating) */}
                {(!isEditMode && !isViewMode) && (
                    <div className="drawer-section">
                        <label>Loại & Lĩnh vực</label>
                        <div className="d-flex flex-column gap-2">
                            <div className="d-flex gap-2">
                                <button className={`btn btn-sm flex-fill ${questionType === 'multiple-choice' ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => handleTypeChange('multiple-choice')}>Trắc nghiệm</button>
                                <button className={`btn btn-sm flex-fill ${questionType === 'essay' ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => handleTypeChange('essay')}>Tự luận</button>
                            </div>
                            <div className="d-flex gap-2">
                                <button className={`btn btn-sm flex-fill ${category === 'CO_SO' ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => handleCategoryChange('CO_SO')}>Cơ sở</button>
                                <button className={`btn btn-sm flex-fill ${category === 'CHUYEN_MON' ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => handleCategoryChange('CHUYEN_MON')}>Chuyên môn</button>
                            </div>
                        </div>
                    </div>
                )}

                <div className="drawer-section">
                    <label>Thông tin bộ đề</label>
                    <div className="form-group mb-2">
                        <input
                            type="text"
                            className={`form-control ${nameError ? 'is-invalid' : ''}`}
                            placeholder="Tên bộ đề..."
                            value={name}
                            onChange={handleNameChange}
                            disabled={isViewMode}
                        />
                        {nameError && <div className="text-danger small mt-1">{nameError}</div>}
                    </div>
                    <div className="form-group">
                        <div className="input-group">
                            <span className="input-group-text"><FiClock /></span>
                            <input
                                type="number"
                                className="form-control"
                                placeholder="Thời gian (giây)"
                                value={duration}
                                onChange={e => setDuration(e.target.value)}
                                disabled={isViewMode}
                            />
                        </div>
                    </div>
                </div>

                <div className="drawer-section flex-grow-1 d-flex flex-column" style={{ minHeight: 0 }}>
                    <div className="d-flex justify-content-between align-items-center mb-2">
                        <label className="mb-0">Danh sách đã chọn ({currentCount})</label>
                        {currentCount > 0 && !isViewMode && (
                            <button className="btn btn-link btn-sm text-danger p-0 text-decoration-none" onClick={clearSelection}>
                                Xóa hết
                            </button>
                        )}
                    </div>

                    <div className="mb-2">
                        <SearchInput
                            className="form-control"
                            value={selectedSearchTerm}
                            onChange={e => setSelectedSearchTerm(e.target.value)}
                            placeholder="Tìm câu đã chọn..."
                        />
                    </div>

                    <div className="selected-list-mobile flex-grow-1 overflow-auto border rounded p-2">
                        {currentCount === 0 ? <p className="text-muted text-center small my-3">Chưa chọn câu hỏi nào</p> :
                            filteredSelectedQuestions.length === 0 ? <p className="text-muted text-center small my-3">Không tìm thấy kết quả</p> :
                                filteredSelectedQuestions.map((q) => (
                                    <div key={q.id} className={`selected-item-card ${q.isPriority ? 'priority' : ''}`}>
                                        <span className="item-number">{selectedQuestions.findIndex(sq => sq.id === q.id) + 1}</span>
                                        <div className="item-content-wrap">
                                            <div className="item-content">{q.content}</div>
                                            {q.isPriority && <span className="question-priority-badge">★ Ưu tiên</span>}
                                        </div>
                                        {!isViewMode && <button className="remove-btn" onClick={(e) => { e.stopPropagation(); removeFromSelection(q.id) }}><FiX /></button>}
                                    </div>
                                ))
                        }
                    </div>
                </div>

                <div className="drawer-actions mt-3">
                    <button
                        className="btn btn-primary w-100 py-2 fw-bold"
                        onClick={() => {
                            handleSave();
                            // Đừng đóng ngay nếu có lỗi, nhưng handleSave xử lý validation
                        }}
                        disabled={mutation.isPending || currentCount === 0 || isViewMode || !!nameError}
                    >
                        {mutation.isPending ? 'Đang lưu...' : (isEditMode ? 'Cập nhật bộ đề' : 'Lưu bộ đề mới')}
                    </button>
                </div>
            </MobileDrawer>

            {/* Nội dung chính */}
            <div className="exam-content">
                {/* Cột kho câu hỏi */}
                <div className="exam-column question-pool">
                    <div className="column-card">
                        <div className="column-header">
                            <div className="column-title">
                                <FiList className="icon" />
                                <span>
                                    Kho câu hỏi ({filteredQuestions.length}{filteredQuestions.length !== questions.length ? `/${questions.length}` : ''})
                                </span>
                            </div>
                            <div className="header-actions">
                                {!isViewMode && (
                                    <>
                                        {/* Input ẩn để chọn file */}
                                        <input
                                            type="file"
                                            accept=".docx"
                                            ref={fileInputRef}
                                            style={{ display: 'none' }}
                                            onChange={handleImportDocx}
                                        />
                                        <button className="icon-btn" onClick={triggerImport} title="Import DOCX" disabled={isImporting}>
                                            <FiUpload size={18} />
                                        </button>
                                        <button className="icon-btn rotate" onClick={() => refetch()} title="Làm mới">
                                            <FiRefreshCw size={18} />
                                        </button>
                                        {questionType === 'multiple-choice' && (
                                            <button
                                                className="random-btn"
                                                onClick={handleRandomSelect}
                                                disabled={isRandomizing || isLoadingPool}
                                            >
                                                <FiShuffle /> {isRandomizing ? 'Đang random...' : randomButtonLabel}
                                            </button>
                                        )}
                                    </>
                                )}
                                <SearchInput
                                    className="exam-search-box"
                                    value={searchTerm}
                                    onChange={e => setSearchTerm(e.target.value)}
                                    placeholder="Tìm kiếm..."
                                />
                                {questionType === 'multiple-choice' && (
                                    <select
                                        className="pool-topic-filter-select"
                                        value={poolTopicFilter}
                                        onChange={(event) => setPoolTopicFilter(event.target.value)}
                                        aria-label="Lọc chuyên đề kho câu hỏi"
                                    >
                                        <option value="all">Tất cả chuyên đề</option>
                                        {availableTopicOptions.map((topic) => (
                                            <option key={topic.value} value={topic.value}>
                                                {topic.label}
                                            </option>
                                        ))}
                                    </select>
                                )}
                            </div>
                        </div>

                        <div className="question-list">
                            {isLoadingPool ? (
                                <div className="exam-empty-state"><div className="spinner"></div></div>
                            ) : filteredQuestions.length === 0 ? (
                                <div className="exam-empty-state"><p>Không tìm thấy câu hỏi</p></div>
                            ) : (
                                <>
                                    <div className="question-row header-row" onClick={handleSelectAll}>
                                        <div className="checkbox-col">
                                            {selectedIds.size > 0 && selectedIds.size === filteredQuestions.length ? <FiCheckSquare className="text-primary" /> : <FiSquare />}
                                        </div>
                                        <div className="content-col">Chọn tất cả ({filteredQuestions.length})</div>
                                    </div>
                                    {filteredQuestions.map(q => {
                                        const isSelected = selectedIds.has(q.id);
                                        return (
                                            <div
                                                key={q.id}
                                                className={`question-row ${isSelected ? 'selected' : ''} ${q.isPriority ? 'priority' : ''}`}
                                                onClick={() => !isViewMode && toggleSelection(q)}
                                                style={isViewMode ? { cursor: 'default' } : {}}
                                            >
                                                <div className="checkbox-col">
                                                    {isSelected ? <FiCheckSquare className="text-primary" /> : <FiSquare className="text-muted" />}
                                                </div>
                                                <div className="content-col">
                                                    <p className="question-text">{q.content}</p>
                                                    <div className="question-meta">
                                                        <span className="question-id">{q.id}</span>
                                                        {q.isPriority && <span className="question-priority-badge">★ Ưu tiên</span>}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </>
                            )}
                        </div>
                    </div>
                </div>

                {/* Cột cấu hình và câu đã chọn - Desktop Only */}
                <div className="exam-column exam-config desktop-only">
                    <div className="column-card config-card">
                        <div className="column-header">
                            <div className="column-title"><FiFileText className="icon" /><span>Cấu hình đề thi</span></div>
                        </div>
                        <div className="config-body">
                            <div className="form-group">
                                <label>Tên bộ đề</label>
                                <input
                                    type="text"
                                    placeholder="Ví dụ: Đề thi thử số 1"
                                    value={name}
                                    onChange={handleNameChange}
                                    disabled={isViewMode}
                                    className={nameError ? 'input-error' : ''}
                                />
                                {nameError && <div className="error-message"><FiAlertCircle /> {nameError}</div>}
                            </div>
                            <div className="form-group">
                                <label>Thời gian (giây)</label>
                                <div className="modern-input-group">
                                    <span className="input-group-addon">
                                        <FiClock />
                                    </span>
                                    <input
                                        type="number"
                                        value={duration}
                                        onChange={e => setDuration(e.target.value)}
                                        min="1"
                                        className="no-border-input"
                                        placeholder="Nhập giây"
                                        disabled={isViewMode}
                                    />
                                </div>
                            </div>
                            <div className="info-badge">
                                <span>{typeLabel} • {categoryLabel}</span>
                            </div>
                        </div>
                    </div>

                    {/* Danh sách câu đã chọn */}
                    <div className="column-card selected-card">
                        <div className="column-header selected-header-layout">
                            <div className="header-top-row">
                                <div className="column-title">
                                    <FiCheckSquare className="icon" />
                                    <span>Đã chọn</span>
                                    <span className="count-badge">{currentCount}</span>
                                </div>
                                {currentCount > 0 && !isViewMode && (
                                    <button className="config-clear-btn" onClick={clearSelection}>
                                        <FiTrash2 /> Xóa hết
                                    </button>
                                )}
                            </div>

                            <div className="header-search-row">
                                <SearchInput
                                    className="exam-search-box full-width small-search"
                                    value={selectedSearchTerm}
                                    onChange={e => setSelectedSearchTerm(e.target.value)}
                                    placeholder="Tìm câu đã chọn..."
                                />
                            </div>
                        </div>
                        <div className="selected-list">
                            {currentCount === 0 ? <div className="exam-empty-state exam-empty-state--small"><p>Chưa chọn câu hỏi nào</p></div> :
                                filteredSelectedQuestions.length === 0 ? <div className="exam-empty-state exam-empty-state--small"><p>Không tìm thấy câu hỏi phù hợp</p></div> :
                                    filteredSelectedQuestions.map((q, i) => (
                                        <div key={q.id || i} className={`selected-item ${q.isPriority ? 'priority' : ''}`}>
                                            <span className="item-number">{selectedQuestions.findIndex(sq => sq.id === q.id) + 1}</span>
                                            <div className="item-content-wrap">
                                                <p className="item-content">{q.content}</p>
                                                {q.isPriority && <span className="question-priority-badge">★ Ưu tiên</span>}
                                            </div>
                                            {!isViewMode && <button className="remove-btn" onClick={(e) => { e.stopPropagation(); removeFromSelection(q.id) }}><FiX /></button>}
                                        </div>
                                    ))
                            }
                        </div>
                        <div className="save-section">
                            <button className="save-btn" onClick={handleSave} disabled={mutation.isPending || currentCount === 0 || isViewMode || !!nameError} style={isViewMode ? { display: 'none' } : {}}>
                                {mutation.isPending ? 'Đang lưu...' : (isEditMode ? 'Cập nhật bộ đề' : 'Lưu bộ đề mới')}
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <ImportErrorModal
                isOpen={missingQuestions.length > 0}
                onClose={() => setMissingQuestions([])}
                missingQuestions={missingQuestions}
            />
        </div>
    );
};

export default ExamCreationPage;

