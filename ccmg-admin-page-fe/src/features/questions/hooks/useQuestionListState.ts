import React from 'react';
import useSearch from '../../../hooks/useSearch';
import useClampedPagination from '../../../hooks/useClampedPagination';
import {
  buildQuestionDuplicateKey,
  matchesQuestionContentByKeyword,
  normalizeTextForSearchCompare,
} from '../../../utils/stringUtils';

export type QuestionListItemModel = {
  id?: string | number;
  type?: string;
  category?: string;
  status?: string;
  translations?: Record<string, {
    content?: string;
    explanation?: string;
    answers?: Array<Record<string, unknown>>;
    audioKey?: string;
  }>;
  topicNumber?: string | number;
  audioUrl?: string;
  voiceUrl?: string;
  createdAt?: string | number | Date;
  updatedAt?: string | number | Date;
  isLawUpdating?: boolean;
  isPriority?: boolean;
  usedInExams?: unknown[];
  [key: string]: unknown;
};

type UseQuestionListStateOptions = {
  questions?: QuestionListItemModel[];
  categoryValues: string[];
  statusValues: string[];
  pageSize: number;
};

const DEFAULT_QUESTION_STATUS = 'active';
const MULTIPLE_CHOICE_TYPE = 'multiple-choice';
const ESSAY_TYPE = 'essay';

// Chuẩn hóa loại câu hỏi để các filter không phụ thuộc dữ liệu thiếu type.
const sanitizeQuestionType = (value: unknown) => {
  if (value === ESSAY_TYPE) return ESSAY_TYPE;
  return MULTIPLE_CHOICE_TYPE;
};

// Đọc enum category từ danh sách hợp lệ để không tự suy luận alias ngoài contract API.
const resolveQuestionCategory = (value: unknown, categoryValues: string[]) => {
  const category = String(value || '').trim();
  return categoryValues.includes(category) ? category : '';
};

// Đọc trạng thái theo enum hiện tại; dữ liệu thiếu trạng thái được xem là active.
const resolveQuestionStatus = (value: unknown, statusValues: string[]) => {
  const status = String(value || '').trim();
  return statusValues.includes(status) ? status : DEFAULT_QUESTION_STATUS;
};

// Tạo khóa trùng câu hỏi theo phạm vi loại và category đang xét.
const getDuplicateScopeKey = (question: QuestionListItemModel, categoryValues: string[]) => {
  const normalizedCategory = resolveQuestionCategory(question?.category, categoryValues);
  const questionType = sanitizeQuestionType(question?.type);
  const duplicateKey = buildQuestionDuplicateKey(question);
  if (!duplicateKey) return '';
  return `${questionType}::${normalizedCategory}::${duplicateKey}`;
};

// Chuẩn hóa chuyên đề thành số nguyên để dùng chung cho lọc và bulk action.
const parseTopicNumberFromQuestion = (question: QuestionListItemModel) => {
  const parsedTopicNumber = Number.parseInt(String(question?.topicNumber ?? ''), 10);
  return Number.isInteger(parsedTopicNumber) ? parsedTopicNumber : null;
};

// Kiểm tra chuỗi audio có dữ liệu thật hay không.
const hasAudioValue = (value: unknown) => String(value || '').trim().length > 0;

// Kiểm tra audio cấp câu hỏi.
const hasQuestionAudio = (question: QuestionListItemModel) => {
  const viLang = question?.translations?.vi;
  return hasAudioValue(viLang?.audioKey)
    || hasAudioValue(question?.audioUrl)
    || hasAudioValue(question?.voiceUrl);
};

// Kiểm tra audio của đáp án theo các trường media mà API có thể trả về.
const hasOptionAudio = (option: Record<string, unknown>) => (
  hasAudioValue(option?.audioKey)
  || hasAudioValue(option?.audioUrl)
  || hasAudioValue(option?.voiceUrl)
);

// Câu trắc nghiệm thiếu audio khi thiếu voice câu hỏi hoặc thiếu voice bất kỳ đáp án nào.
const isMissingAudioQuestion = (question: QuestionListItemModel) => {
  const viLang = question?.translations?.vi;
  const options = Array.isArray(viLang?.answers) ? viLang.answers : [];
  if (!hasQuestionAudio(question)) return true;
  if (options.length === 0) return true;
  return options.some((option) => !hasOptionAudio(option));
};

// Chuyển thời gian về timestamp an toàn để sort không phát sinh NaN.
const getComparableTime = (value: unknown) => {
  const timestamp = new Date(String(value || '')).getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
};

const sortByNewest = (leftQuestion: QuestionListItemModel, rightQuestion: QuestionListItemModel) => {
  const leftTime = getComparableTime(leftQuestion.updatedAt || leftQuestion.createdAt);
  const rightTime = getComparableTime(rightQuestion.updatedAt || rightQuestion.createdAt);
  return rightTime - leftTime;
};

// Hook gom toàn bộ state lọc, tìm kiếm, sort, phân trang và danh sách bulk candidate của trang câu hỏi.
const useQuestionListState = ({
  questions = [],
  categoryValues,
  statusValues,
  pageSize,
}: UseQuestionListStateOptions) => {
  const [filterType, setFilterType] = React.useState('all');
  const [filterCategory, setFilterCategory] = React.useState('all');
  const [filterTopicNumber, setFilterTopicNumber] = React.useState('all');
  const [filterLanguage, setFilterLanguage] = React.useState('all');
  const [filterStatus, setFilterStatus] = React.useState(DEFAULT_QUESTION_STATUS);
  const [sortBy, setSortBy] = React.useState('newest');
  const { searchTerm, setSearchTerm, debouncedSearchTerm } = useSearch();

  const safeQuestions = React.useMemo(
    () => (Array.isArray(questions) ? questions : []),
    [questions]
  );
  const normalizedSearch = normalizeTextForSearchCompare(debouncedSearchTerm);
  const selectedTopicNumber = Number.isInteger(Number.parseInt(filterTopicNumber, 10))
    ? Number.parseInt(filterTopicNumber, 10)
    : null;

  // Tính tập khóa trùng theo đúng phạm vi filter hiện tại để tránh báo trùng ngoài ngữ cảnh người dùng đang xem.
  const duplicateContentKeys = React.useMemo(() => {
    const keyToIdSetMap = new Map<string, Set<string>>();

    safeQuestions.forEach((question) => {
      const questionType = sanitizeQuestionType(question?.type);
      const normalizedCategory = resolveQuestionCategory(question?.category, categoryValues);

      if (filterType !== 'all' && questionType !== filterType) return;
      if (filterCategory !== 'all' && normalizedCategory !== filterCategory) return;
      if (filterLanguage !== 'all' && (!question?.translations || !question.translations[filterLanguage] || !question.translations[filterLanguage].content)) return;
      if (selectedTopicNumber !== null) {
        if (questionType !== MULTIPLE_CHOICE_TYPE) return;
        if (parseTopicNumberFromQuestion(question) !== selectedTopicNumber) return;
      }
      if (resolveQuestionStatus(question?.status, statusValues) !== filterStatus) return;
      const contentText = question?.translations?.vi?.content || '';
      if (!matchesQuestionContentByKeyword(contentText, normalizedSearch)) return;

      const scopedKey = getDuplicateScopeKey(question, categoryValues);
      const normalizedId = String(question?.id || '').trim();
      if (!scopedKey || !normalizedId) return;

      if (!keyToIdSetMap.has(scopedKey)) {
        keyToIdSetMap.set(scopedKey, new Set());
      }
      keyToIdSetMap.get(scopedKey)?.add(normalizedId);
    });

    const duplicatedKeys = new Set<string>();
    keyToIdSetMap.forEach((idSet, key) => {
      if (idSet.size > 1) duplicatedKeys.add(key);
    });

    return duplicatedKeys;
  }, [categoryValues, filterCategory, filterStatus, filterType, filterLanguage, normalizedSearch, safeQuestions, selectedTopicNumber, statusValues]);

  // Lọc và sắp xếp danh sách hiển thị theo đúng các điều kiện đang chọn trên toolbar.
  const filteredQuestions = React.useMemo(() => (
    safeQuestions
      .filter((question) => {
        const usageCount = Array.isArray(question.usedInExams) ? question.usedInExams.length : 0;
        const normalizedContentKey = getDuplicateScopeKey(question, categoryValues);

        if (filterType !== 'all' && sanitizeQuestionType(question.type) !== filterType) return false;
        if (filterLanguage !== 'all' && (!question?.translations || !question.translations[filterLanguage] || !question.translations[filterLanguage].content)) return false;
        if (filterCategory !== 'all') {
          const questionCategory = resolveQuestionCategory(question.category, categoryValues);
          if (questionCategory !== filterCategory) return false;
        }
        if (selectedTopicNumber !== null) {
          if (sanitizeQuestionType(question.type) !== MULTIPLE_CHOICE_TYPE) return false;
          if (parseTopicNumberFromQuestion(question) !== selectedTopicNumber) return false;
        }
        const contentText = question?.translations?.vi?.content || '';
        if (!matchesQuestionContentByKeyword(contentText, normalizedSearch)) return false;
        if (resolveQuestionStatus(question?.status, statusValues) !== filterStatus) return false;
        if (sortBy === 'law_updating' && !question.isLawUpdating) return false;
        if (sortBy === 'priority' && !question.isPriority) return false;
        if (sortBy === 'most_used' && usageCount === 0) return false;
        if (sortBy === 'least_used' && usageCount > 0) return false;
        if (sortBy === 'duplicate_content' && !duplicateContentKeys.has(normalizedContentKey)) return false;
        if (sortBy === 'missing_audio') {
          if (sanitizeQuestionType(question?.type) !== MULTIPLE_CHOICE_TYPE) return false;
          if (!isMissingAudioQuestion(question)) return false;
        }

        return true;
      })
      .sort((leftQuestion, rightQuestion) => {
        if (
          sortBy === 'newest'
          || sortBy === 'law_updating'
          || sortBy === 'priority'
          || sortBy === 'duplicate_content'
          || sortBy === 'missing_audio'
        ) {
          return sortByNewest(leftQuestion, rightQuestion);
        }

        const leftUsageCount = Array.isArray(leftQuestion.usedInExams) ? leftQuestion.usedInExams.length : 0;
        const rightUsageCount = Array.isArray(rightQuestion.usedInExams) ? rightQuestion.usedInExams.length : 0;

        if (sortBy === 'most_used') {
          const usageDelta = rightUsageCount - leftUsageCount;
          return usageDelta !== 0 ? usageDelta : sortByNewest(leftQuestion, rightQuestion);
        }
        if (sortBy === 'least_used') {
          const usageDelta = leftUsageCount - rightUsageCount;
          return usageDelta !== 0 ? usageDelta : sortByNewest(leftQuestion, rightQuestion);
        }

        return 0;
      })
  ), [categoryValues, duplicateContentKeys, filterCategory, filterStatus, filterType, filterLanguage, normalizedSearch, safeQuestions, selectedTopicNumber, sortBy, statusValues]);

  // Các danh sách candidate chỉ lấy câu trắc nghiệm vì backend bulk action hiện chỉ xử lý nhóm này.
  const quickTopicCandidateQuestions = React.useMemo(
    () => filteredQuestions.filter((question) => sanitizeQuestionType(question?.type) === MULTIPLE_CHOICE_TYPE),
    [filteredQuestions]
  );
  const quickStatusCandidateQuestions = React.useMemo(
    () => filteredQuestions
      .filter((question) => sanitizeQuestionType(question?.type) === MULTIPLE_CHOICE_TYPE)
      .map((question) => ({
        ...question,
        status: resolveQuestionStatus(question?.status, statusValues),
      })),
    [filteredQuestions, statusValues]
  );
  const bulkDeleteTopicCandidates = React.useMemo(() => {
    if (selectedTopicNumber === null) return [];
    return filteredQuestions.filter((question) => (
      sanitizeQuestionType(question?.type) === MULTIPLE_CHOICE_TYPE
      && parseTopicNumberFromQuestion(question) === selectedTopicNumber
    ));
  }, [filteredQuestions, selectedTopicNumber]);

  // Phân trang được reset khi điều kiện lọc/search/sort đổi để tránh rơi vào trang trống.
  const {
    currentPage,
    setCurrentPage,
    paginatedItems: paginatedQuestions,
  } = useClampedPagination(filteredQuestions, {
    pageSize,
    resetKey: `${filterType}|${filterCategory}|${filterTopicNumber}|${filterStatus}|${filterLanguage}|${sortBy}|${debouncedSearchTerm}`,
  });

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return {
    filterType,
    filterCategory,
    filterTopicNumber,
    filterStatus,
    filterLanguage,
    sortBy,
    searchTerm,
    selectedTopicNumber,
    filteredQuestions,
    quickTopicCandidateQuestions,
    quickStatusCandidateQuestions,
    bulkDeleteTopicCandidates,
    currentPage,
    paginatedQuestions,
    totalQuestionsCount: safeQuestions.length,
    filteredQuestionsCount: filteredQuestions.length,
    setFilterType,
    setFilterCategory,
    setFilterTopicNumber,
    setFilterStatus,
    setFilterLanguage,
    setSortBy,
    setSearchTerm,
    handlePageChange,
  };
};

export default useQuestionListState;
