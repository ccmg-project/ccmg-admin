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
  translations?: Record<string, QuestionTranslationModel>;
  topicNumber?: string | number;
  isVerified?: boolean;
  audioKey?: string;
  audioUrl?: string;
  voiceUrl?: string;
  audioPresignedUrl?: string;
  createdAt?: string | number | Date;
  updatedAt?: string | number | Date;
  isLawUpdating?: boolean;
  isPriority?: boolean;
  usedInExams?: unknown[];
  [key: string]: unknown;
};

type QuestionTranslationModel = {
  content?: string;
  explanation?: string;
  answers?: Array<Record<string, unknown>>;
  audioKey?: string;
  audioUrl?: string;
  voiceUrl?: string;
  audioPresignedUrl?: string;
};

type UseQuestionListStateOptions = {
  questions?: QuestionListItemModel[];
  categoryValues: string[];
  statusValues: string[];
  pageSize: number;
  initialFilters?: Partial<QuestionListFilters>;
};

const DEFAULT_QUESTION_STATUS = 'active';
const MULTIPLE_CHOICE_TYPE = 'multiple-choice';
const ESSAY_TYPE = 'essay';

export type QuestionListFilters = {
  filterType: string;
  filterCategory: string;
  filterTopicNumber: string;
  filterLanguage: string;
  filterStatus: string;
  sortBy: string;
  searchTerm: string;
};

// Normalize question type so filters do not depend on missing API fields.
const sanitizeQuestionType = (value: unknown) => {
  if (value === ESSAY_TYPE) return ESSAY_TYPE;
  return MULTIPLE_CHOICE_TYPE;
};

// Resolve category strictly from API-supported values.
const resolveQuestionCategory = (value: unknown, categoryValues: string[]) => {
  const category = String(value || '').trim();
  return categoryValues.includes(category) ? category : '';
};

// Missing status is treated as active to match current list behavior.
const resolveQuestionStatus = (value: unknown, statusValues: string[]) => {
  const status = String(value || '').trim();
  return statusValues.includes(status) ? status : DEFAULT_QUESTION_STATUS;
};

// Build a duplicate key inside the current question type and category scope.
const getDuplicateScopeKey = (question: QuestionListItemModel, categoryValues: string[]) => {
  const normalizedCategory = resolveQuestionCategory(question?.category, categoryValues);
  const questionType = sanitizeQuestionType(question?.type);
  const duplicateKey = buildQuestionDuplicateKey(question);
  if (!duplicateKey) return '';
  return `${questionType}::${normalizedCategory}::${duplicateKey}`;
};

// Normalize topic number for filters and bulk actions.
const parseTopicNumberFromQuestion = (question: QuestionListItemModel) => {
  const parsedTopicNumber = Number.parseInt(String(question?.topicNumber ?? ''), 10);
  return Number.isInteger(parsedTopicNumber) ? parsedTopicNumber : null;
};

// Check whether an audio field contains a real value.
const hasAudioValue = (value: unknown) => String(value || '').trim().length > 0;

// Only translations with actual content should be checked for missing audio.
const hasTranslationContent = (translation?: QuestionTranslationModel | null) => (
  String(translation?.content || '').trim().length > 0
);

// Check answer audio across media fields returned by the API.
const hasOptionAudio = (option: Record<string, unknown>) => (
  hasAudioValue(option?.audioKey)
  || hasAudioValue(option?.audioUrl)
  || hasAudioValue(option?.voiceUrl)
  || hasAudioValue(option?.audioPresignedUrl)
);

const hasTranslationQuestionAudio = (
  question: QuestionListItemModel,
  language: string,
  translation?: QuestionTranslationModel
) => (
  hasAudioValue(translation?.audioKey)
  || hasAudioValue(translation?.audioUrl)
  || hasAudioValue(translation?.voiceUrl)
  || hasAudioValue(translation?.audioPresignedUrl)
  || (
    language === 'vi'
    && (
      hasAudioValue(question?.audioKey)
      || hasAudioValue(question?.audioUrl)
      || hasAudioValue(question?.voiceUrl)
      || hasAudioValue(question?.audioPresignedUrl)
    )
  )
);

const getTranslationEntriesToCheck = (
  question: QuestionListItemModel,
  filterLanguage: string
) => {
  const translations = question?.translations || {};

  if (filterLanguage !== 'all') {
    const translation = translations[filterLanguage];
    return hasTranslationContent(translation)
      ? [[filterLanguage, translation] as const]
      : [];
  }

  return Object.entries(translations).filter(([, translation]) => (
    hasTranslationContent(translation)
  ));
};

const hasOptionContent = (option: Record<string, unknown>) => (
  String(option?.text || '').trim().length > 0
);

// Missing audio checks every translated question and translated answer that already has content.
const isMissingAudioQuestion = (
  question: QuestionListItemModel,
  filterLanguage: string
) => {
  const translationEntries = getTranslationEntriesToCheck(question, filterLanguage);
  if (translationEntries.length === 0) return true;

  return translationEntries.some(([language, translation]) => {
    const options = Array.isArray(translation?.answers) ? translation.answers : [];
    const optionsWithContent = options.filter(hasOptionContent);

    if (!hasTranslationQuestionAudio(question, language, translation)) return true;
    if (optionsWithContent.length === 0) return true;
    return optionsWithContent.some((option) => !hasOptionAudio(option));
  });
};

// Convert dates to comparable timestamps without producing NaN.
const getComparableTime = (value: unknown) => {
  const timestamp = new Date(String(value || '')).getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
};

const sortByNewest = (leftQuestion: QuestionListItemModel, rightQuestion: QuestionListItemModel) => {
  const leftTime = getComparableTime(leftQuestion.updatedAt || leftQuestion.createdAt);
  const rightTime = getComparableTime(rightQuestion.updatedAt || rightQuestion.createdAt);
  return rightTime - leftTime;
};

// Keep question list filtering, sorting, pagination, and bulk candidates in one hook.
const useQuestionListState = ({
  questions = [],
  categoryValues,
  statusValues,
  pageSize,
  initialFilters = {},
}: UseQuestionListStateOptions) => {
  const [filterType, setFilterType] = React.useState(initialFilters.filterType || 'all');
  const [filterCategory, setFilterCategory] = React.useState(initialFilters.filterCategory || 'all');
  const [filterTopicNumber, setFilterTopicNumber] = React.useState(initialFilters.filterTopicNumber || 'all');
  const [filterLanguage, setFilterLanguage] = React.useState(initialFilters.filterLanguage || 'all');
  const [filterStatus, setFilterStatus] = React.useState(initialFilters.filterStatus || DEFAULT_QUESTION_STATUS);
  const [sortBy, setSortBy] = React.useState(initialFilters.sortBy || 'newest');
  const { searchTerm, setSearchTerm, debouncedSearchTerm } = useSearch(initialFilters.searchTerm || '');

  const safeQuestions = React.useMemo(
    () => (Array.isArray(questions) ? questions : []),
    [questions]
  );
  const normalizedSearch = normalizeTextForSearchCompare(debouncedSearchTerm);
  const selectedTopicNumber = Number.isInteger(Number.parseInt(filterTopicNumber, 10))
    ? Number.parseInt(filterTopicNumber, 10)
    : null;

  // Calculate duplicate keys within the current filter context only.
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

  // Filter and sort the visible list by the selected toolbar conditions.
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
          if (!isMissingAudioQuestion(question, filterLanguage)) return false;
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

  // Bulk candidates are limited to multiple-choice questions because backend bulk actions support that group.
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

  // Reset pagination when filter, search, or sort conditions change.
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
