import React, { useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import QuestionPreviewModal from './QuestionPreviewModal';
import QuestionListToolbar from './QuestionListToolbar';
import type { FilterOption } from './QuestionListToolbar';
import QuestionListContent from './QuestionListContent';
import QuestionBulkVoiceModal from '../BulkVoiceGeneration/QuestionBulkVoiceModal';
import QuestionImportModal from '../QuestionImportModal/QuestionImportModal';
import {
  confirmQuestionsImport,
  downloadAllQuestionsExport,
  importQuestionsFromSpreadsheet,
} from 'features/questions/api/questionApi';
import { QUESTION_CATEGORY_OPTIONS, QUESTION_STATUS_OPTIONS } from '../../constants';
import useQuestionListState, {
  type QuestionListFilters,
  type QuestionListItemModel,
} from '../../hooks/useQuestionListState';
import { useAuth } from '../../../../context/authContextState';
import QuickTopicUpdateModal from './QuickTopicUpdateModal';
import QuickStatusUpdateModal from './QuickStatusUpdateModal';
import type { DataActionItem } from '../../../../shared/types/ui';
import type { BulkDeleteByTopicPayload, BulkStatusPayload, BulkTopicPayload, QuestionRecord } from '../../types';
import {
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  SoundOutlined,
  UploadOutlined,
} from '@ant-design/icons';

type QuestionListProps = {
  questions: QuestionListItemModel[];
  onEdit: (question: QuestionListItemModel) => void;
  onDelete: (questionId: string) => void | Promise<void>;
  onRefresh?: () => void;
  onBulkUpdateTopic?: (payload: BulkTopicPayload) => void | Promise<void>;
  onBulkUpdateStatus?: (payload: BulkStatusPayload) => void | Promise<void>;
  onBulkDeleteByTopic?: (payload: BulkDeleteByTopicPayload) => void | Promise<void>;
  busyQuestionId?: string | null;
  isRefreshing?: boolean;
};

const QUESTION_TYPE_FILTERS = [
  { value: 'all', label: 'Tất cả' },
  { value: 'multiple-choice', label: 'Trắc nghiệm' },
  { value: 'essay', label: 'Tự luận' },
];

const CATEGORY_FILTERS = [
  { value: 'all', label: 'Tất cả khối' },
  ...QUESTION_CATEGORY_OPTIONS,
];

const STATUS_FILTERS = QUESTION_STATUS_OPTIONS;
const QUESTION_CATEGORY_VALUES = QUESTION_CATEGORY_OPTIONS.map((option) => option.value);
const QUESTION_STATUS_VALUES = QUESTION_STATUS_OPTIONS.map((option) => option.value);

const getErrorMessage = (error: unknown, fallback: string) => (
  error instanceof Error ? error.message : fallback
);

const TOPIC_NUMBER_FILTERS = [
  { value: 'all', label: 'Tất cả chuyên đề' },
  ...Array.from({ length: 14 }, (_, index) => {
    const topicNumber = index + 1;
    return {
      value: String(topicNumber),
      label: `Chuyên đề ${topicNumber}`,
    };
  }),
];

const SORT_OPTIONS = [
  { value: 'newest', label: 'Mới nhất' },
  { value: 'most_used', label: '🔥 Dùng nhiều' },
  { value: 'least_used', label: '⚠ Chưa dùng' },
  { value: 'law_updating', label: '⚠ Sắp cập nhật' },
  { value: 'priority', label: '★ Ưu tiên' },
  { value: 'duplicate_content', label: '⧉ Trùng câu hỏi' },
  { value: 'missing_audio', label: '🔇 Chưa có audio' },
];

const LANGUAGE_FILTERS = [
  { value: 'all', label: 'Tất cả ngôn ngữ' },
  { value: 'vi', label: 'Tiếng Việt' },
  { value: 'en', label: 'Tiếng Anh' },
  { value: 'th', label: 'Tiếng Thái' },
  { value: 'ko', label: 'Tiếng Hàn' },
  { value: 'zh', label: 'Tiếng Trung' },
];

const FILTER_QUERY_KEYS = {
  type: 'type',
  category: 'category',
  topic: 'topic',
  language: 'lang',
  status: 'status',
  sort: 'sort',
  search: 'q',
} as const;

const hasOptionValue = (options: Array<FilterOption>, value: string) => (
  options.some((option) => option.value === value)
);

const getSearchParamValue = (
  searchParams: URLSearchParams,
  key: string,
  defaultValue: string,
  options?: Array<FilterOption>,
) => {
  const value = String(searchParams.get(key) || '').trim();
  if (!value) return defaultValue;
  if (options && !hasOptionValue(options, value)) return defaultValue;
  return value;
};

const getInitialFiltersFromSearch = (searchParams: URLSearchParams): QuestionListFilters => ({
  filterType: getSearchParamValue(searchParams, FILTER_QUERY_KEYS.type, 'all', QUESTION_TYPE_FILTERS),
  filterCategory: getSearchParamValue(searchParams, FILTER_QUERY_KEYS.category, 'all', CATEGORY_FILTERS),
  filterTopicNumber: getSearchParamValue(searchParams, FILTER_QUERY_KEYS.topic, 'all', TOPIC_NUMBER_FILTERS),
  filterLanguage: getSearchParamValue(searchParams, FILTER_QUERY_KEYS.language, 'all', LANGUAGE_FILTERS),
  filterStatus: getSearchParamValue(searchParams, FILTER_QUERY_KEYS.status, 'active', STATUS_FILTERS),
  sortBy: getSearchParamValue(searchParams, FILTER_QUERY_KEYS.sort, 'newest', SORT_OPTIONS),
  searchTerm: String(searchParams.get(FILTER_QUERY_KEYS.search) || ''),
});

const setParamIfNeeded = (
  searchParams: URLSearchParams,
  key: string,
  value: string,
  defaultValue: string,
) => {
  const normalizedValue = String(value || '').trim();
  if (!normalizedValue || normalizedValue === defaultValue) {
    searchParams.delete(key);
    return;
  }
  searchParams.set(key, normalizedValue);
};

const QuestionList: React.FC<QuestionListProps> = ({
  questions,
  onEdit,
  onDelete,
  onRefresh,
  onBulkUpdateTopic,
  onBulkUpdateStatus,
  onBulkDeleteByTopic,
  busyQuestionId,
  isRefreshing,
}) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const [selectedQuestion, setSelectedQuestion] = useState<QuestionListItemModel | null>(null);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importPreviewResult, setImportPreviewResult] = useState<QuestionRecord | null>(null);
  const [importCommitResult, setImportCommitResult] = useState<QuestionRecord | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isQuickTopicModalOpen, setIsQuickTopicModalOpen] = useState(false);
  const [isQuickStatusModalOpen, setIsQuickStatusModalOpen] = useState(false);
  const [isBulkVoiceModalOpen, setIsBulkVoiceModalOpen] = useState(false);
  const [isBulkUpdatingTopic, setIsBulkUpdatingTopic] = useState(false);
  const [isBulkUpdatingStatus, setIsBulkUpdatingStatus] = useState(false);
  const [isBulkDeletingTopic, setIsBulkDeletingTopic] = useState(false);
  const importSessionRef = useRef(0);
  const ITEMS_PER_PAGE = 15;
  const currentSearch = searchParams.toString();
  const questionsReturnTo = `/questions${currentSearch ? `?${currentSearch}` : ''}`;
  const canExportQuestions = Array.isArray(user?.roles) && user.roles.includes('admin');
  const initialFilters = React.useMemo(
    () => getInitialFiltersFromSearch(searchParams),
    // Initial filters are read once when the list mounts. Runtime changes are pushed from state to the URL below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const {
    filterType, filterCategory, filterTopicNumber, filterStatus, filterLanguage, sortBy, searchTerm,
    selectedTopicNumber, filteredQuestions, quickTopicCandidateQuestions,
    quickStatusCandidateQuestions, bulkDeleteTopicCandidates, currentPage,
    paginatedQuestions, totalQuestionsCount, filteredQuestionsCount,
    setFilterType, setFilterCategory, setFilterTopicNumber, setFilterStatus,
    setFilterLanguage, setSortBy, setSearchTerm, handlePageChange,
  } = useQuestionListState({
    questions,
    categoryValues: QUESTION_CATEGORY_VALUES,
    statusValues: QUESTION_STATUS_VALUES,
    pageSize: ITEMS_PER_PAGE,
    initialFilters,
  });

  React.useEffect(() => {
    const nextSearchParams = new URLSearchParams(searchParams);

    setParamIfNeeded(nextSearchParams, FILTER_QUERY_KEYS.type, filterType, 'all');
    setParamIfNeeded(nextSearchParams, FILTER_QUERY_KEYS.category, filterCategory, 'all');
    setParamIfNeeded(nextSearchParams, FILTER_QUERY_KEYS.topic, filterTopicNumber, 'all');
    setParamIfNeeded(nextSearchParams, FILTER_QUERY_KEYS.language, filterLanguage, 'all');
    setParamIfNeeded(nextSearchParams, FILTER_QUERY_KEYS.status, filterStatus, 'active');
    setParamIfNeeded(nextSearchParams, FILTER_QUERY_KEYS.sort, sortBy, 'newest');
    setParamIfNeeded(nextSearchParams, FILTER_QUERY_KEYS.search, searchTerm, '');

    if (nextSearchParams.toString() !== searchParams.toString()) {
      setSearchParams(nextSearchParams, { replace: true });
    }
  }, [
    filterCategory,
    filterLanguage,
    filterStatus,
    filterTopicNumber,
    filterType,
    searchParams,
    searchTerm,
    setSearchParams,
    sortBy,
  ]);

  const handleCloseModal = () => setSelectedQuestion(null);
  const handleRefreshClick = () => { if (typeof onRefresh === 'function') onRefresh(); };
  
  const handleOpenImport = () => {
    importSessionRef.current += 1;
    setIsImporting(false);
    setImportPreviewResult(null);
    setImportCommitResult(null);
    setIsImportOpen(true);
  };

  const handleCloseImport = () => {
    importSessionRef.current += 1;
    setIsImporting(false);
    setImportPreviewResult(null);
    setImportCommitResult(null);
    setIsImportOpen(false);
  };

  const handleExportQuestions = async () => {
    setIsExporting(true);
    try {
      await downloadAllQuestionsExport();
      toast.success('Đã xuất file Excel câu hỏi.');
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Không thể xuất file Excel câu hỏi.'));
    } finally {
      setIsExporting(false);
    }
  };

  const handleImportPreview = async (file: File | null, category: string, sheetName = '') => {
    if (!file) {
      toast.error('Vui lòng chọn file để import.');
      return;
    }
    const sessionId = importSessionRef.current;
    setIsImporting(true);
    try {
      const payload = await importQuestionsFromSpreadsheet(file, category, sheetName);
      if (sessionId !== importSessionRef.current) return;
      const data = payload?.data || payload;
      setImportPreviewResult(data);
      setImportCommitResult(null);
      const summary = data?.summary || {};
      const savable = Number(summary.savable ?? summary.valid ?? 0);
      toast.success(`Quét xong: ${savable} có thể lưu, ${summary.warnings || 0} cảnh báo, ${summary.errors || 0} lỗi.`);
    } catch (error: unknown) {
      if (sessionId !== importSessionRef.current) return;
      toast.error(getErrorMessage(error, 'Không thể quét file import.'));
    } finally {
      if (sessionId === importSessionRef.current) setIsImporting(false);
    }
  };

  const handleImportConfirm = async (previewId: string, category: string) => {
    if (!previewId) {
      toast.error('Thiếu mã phiên quét import.');
      return;
    }
    const sessionId = importSessionRef.current;
    setIsImporting(true);
    try {
      const payload = await confirmQuestionsImport(previewId, category);
      if (sessionId !== importSessionRef.current) return;
      const data = payload?.data || payload;
      setImportCommitResult(data);
      if (typeof onRefresh === 'function') onRefresh();
      const summary = data?.summary || {};
      const queued = Number(summary.queued || 0);
      const imported = Number(summary.imported || 0);
      if (queued > 0) {
        toast.success(`Đã gửi duyệt: ${queued} câu.`);
      } else {
        toast.success(`Lưu xong: ${imported} câu.`);
      }
    } catch (error: unknown) {
      if (sessionId !== importSessionRef.current) return;
      toast.error(getErrorMessage(error, 'Không thể lưu dữ liệu import.'));
    } finally {
      if (sessionId === importSessionRef.current) setIsImporting(false);
    }
  };

  const handleBulkTopicUpdate = async ({ questionIds, topicNumber }: BulkTopicPayload) => {
    if (typeof onBulkUpdateTopic !== 'function') return;
    setIsBulkUpdatingTopic(true);
    try {
      await onBulkUpdateTopic({ questionIds, topicNumber });
      setIsQuickTopicModalOpen(false);
    } finally {
      setIsBulkUpdatingTopic(false);
    }
  };

  const handleBulkStatusUpdate = async ({ questionIds, status }: BulkStatusPayload) => {
    if (typeof onBulkUpdateStatus !== 'function') return;
    setIsBulkUpdatingStatus(true);
    try {
      await onBulkUpdateStatus({ questionIds, status });
      setIsQuickStatusModalOpen(false);
    } finally {
      setIsBulkUpdatingStatus(false);
    }
  };

  const handleBulkDeleteByTopic = async () => {
    if (typeof onBulkDeleteByTopic !== 'function' || selectedTopicNumber === null || bulkDeleteTopicCandidates.length === 0) return;
    setIsBulkDeletingTopic(true);
    try {
      await onBulkDeleteByTopic({
        topicNumber: selectedTopicNumber,
        questionIds: bulkDeleteTopicCandidates.map((item) => String(item?.id || '').trim()).filter(Boolean),
      });
    } finally {
      setIsBulkDeletingTopic(false);
    }
  };

  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);

  const questionDataActions: DataActionItem[] = [
    { key: 'import', label: 'Import Excel', icon: <UploadOutlined />, disabled: false, onClick: handleOpenImport },
    ...(canExportQuestions ? [{ key: 'export', label: isExporting ? 'Đang xuất...' : 'Export Excel', icon: <DownloadOutlined />, disabled: isExporting, onClick: handleExportQuestions }] : []),
    { key: 'bulk-voice', label: 'Tạo voice hàng loạt', icon: <SoundOutlined />, disabled: false, onClick: () => setIsBulkVoiceModalOpen(true) },
    { key: 'bulk-topic', label: 'Cập nhật chuyên đề nhanh', icon: <EditOutlined />, disabled: quickTopicCandidateQuestions.length === 0 || isBulkUpdatingTopic, onClick: () => setIsQuickTopicModalOpen(true) },
    { key: 'bulk-status', label: 'Cập nhật trạng thái nhanh', icon: <EditOutlined />, disabled: quickStatusCandidateQuestions.length === 0 || isBulkUpdatingStatus, onClick: () => setIsQuickStatusModalOpen(true) },
    { key: 'bulk-delete-topic', label: selectedTopicNumber === null ? 'Chọn chuyên đề để xóa nhanh' : (isBulkDeletingTopic ? 'Đang gửi yêu cầu xóa...' : `Xóa chuyên đề ${selectedTopicNumber} (${bulkDeleteTopicCandidates.length})`), icon: <DeleteOutlined />, disabled: (selectedTopicNumber === null || bulkDeleteTopicCandidates.length === 0 || isBulkDeletingTopic), onClick: handleBulkDeleteByTopic },
  ];

  return (
    <div style={{ padding: '24px 16px' }}>
      <QuestionListToolbar
        questionTypeOptions={QUESTION_TYPE_FILTERS}
        categoryOptions={CATEGORY_FILTERS}
        statusOptions={STATUS_FILTERS}
        topicNumberOptions={TOPIC_NUMBER_FILTERS}
        languageOptions={LANGUAGE_FILTERS}
        sortOptions={SORT_OPTIONS}
        filterType={filterType}
        filterCategory={filterCategory}
        filterStatus={filterStatus}
        filterTopicNumber={filterTopicNumber}
        filterLanguage={filterLanguage}
        sortBy={sortBy}
        searchTerm={searchTerm}
        filteredQuestionsCount={filteredQuestionsCount}
        totalQuestionsCount={totalQuestionsCount}
        isRefreshing={isRefreshing}
        isMobileFilterOpen={isMobileFilterOpen}
        dataActions={questionDataActions}
        onFilterTypeChange={setFilterType}
        onFilterCategoryChange={setFilterCategory}
        onFilterStatusChange={setFilterStatus}
        onFilterTopicNumberChange={setFilterTopicNumber}
        onFilterLanguageChange={setFilterLanguage}
        onSortChange={setSortBy}
        onSearchChange={setSearchTerm}
        onRefresh={handleRefreshClick}
        onCreateQuestion={() => navigate(`/questions/create${currentSearch ? `?${currentSearch}` : ''}`, {
          state: { returnTo: questionsReturnTo },
        })}
        onOpenMobileFilters={() => setIsMobileFilterOpen(true)}
        onCloseMobileFilters={() => setIsMobileFilterOpen(false)}
      />

      <QuestionListContent
        questions={paginatedQuestions}
        filteredCount={filteredQuestions.length}
        currentPage={currentPage}
        pageSize={ITEMS_PER_PAGE}
        busyQuestionId={busyQuestionId}
        onEdit={onEdit}
        onDelete={onDelete}
        onPreview={setSelectedQuestion}
        onPageChange={handlePageChange}
      />

      {selectedQuestion && (
        <QuestionPreviewModal question={selectedQuestion} onClose={handleCloseModal} />
      )}

      <QuestionImportModal
        isOpen={isImportOpen}
        onClose={handleCloseImport}
        onPreview={handleImportPreview}
        onConfirm={handleImportConfirm}
        isLoading={isImporting}
        previewResult={importPreviewResult}
        commitResult={importCommitResult}
        onResetResult={() => { setImportPreviewResult(null); setImportCommitResult(null); }}
      />

      <QuestionBulkVoiceModal
        defaultCategory={filterCategory}
        defaultTopicNumber={selectedTopicNumber}
        open={isBulkVoiceModalOpen}
        onClose={() => setIsBulkVoiceModalOpen(false)}
        onCompleted={handleRefreshClick}
      />

      <QuickTopicUpdateModal
        isOpen={isQuickTopicModalOpen}
        questions={quickTopicCandidateQuestions}
        isSubmitting={isBulkUpdatingTopic}
        onClose={() => setIsQuickTopicModalOpen(false)}
        onSubmit={handleBulkTopicUpdate}
      />

      <QuickStatusUpdateModal
        isOpen={isQuickStatusModalOpen}
        questions={quickStatusCandidateQuestions}
        isSubmitting={isBulkUpdatingStatus}
        onClose={() => setIsQuickStatusModalOpen(false)}
        onSubmit={handleBulkStatusUpdate}
      />
    </div>
  );
};

export default QuestionList;
