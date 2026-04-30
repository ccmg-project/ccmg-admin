// Component danh sách câu hỏi - có lọc, tìm kiếm và phân trang
import React, { useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useNavigate } from 'react-router-dom';
import 'bootstrap/dist/css/bootstrap.min.css';
import { FiSearch, FiRefreshCw, FiUploadCloud, FiDownload, FiEdit2, FiChevronDown, FiTrash2 } from 'react-icons/fi';
import { toast } from 'react-toastify';
import SearchInput from '../../../../components/common/SearchInput';
import useSearch from '../../../../hooks/useSearch';
import { buildQuestionDuplicateKey, normalizeSpaces } from '../../../../utils/stringUtils';
import './QuestionList.css';
import QuestionListItem from './QuestionListItem';
import QuestionPreviewModal from './QuestionPreviewModal';
import EmptyState from './EmptyState';
import Pagination from '../../../../components/common/Pagination';
import MobileDrawer from '../../../../components/common/MobileDrawer';
import MobileFab from '../../../../components/common/MobileFab';
import QuestionImportModal from '../QuestionImportModal/QuestionImportModal';
import { confirmQuestionsImport, downloadAllQuestionsExport, importQuestionsFromSpreadsheet } from '../../../../services/questionApi';
import { QUESTION_CATEGORY_OPTIONS, QUESTION_STATUS_OPTIONS } from '../../constants';
import { useAuth } from '../../../../context/AuthContext';
import QuickTopicUpdateModal from './QuickTopicUpdateModal';
import QuickStatusUpdateModal from './QuickStatusUpdateModal';

// Bộ lọc loại câu hỏi
const QUESTION_TYPE_FILTERS = [
    { value: 'all', label: 'Tất cả' },
    { value: 'multiple-choice', label: 'Trắc nghiệm' },
    { value: 'essay', label: 'Tự luận' },
];

// Bộ lọc lĩnh vực
const CATEGORY_FILTERS = [
    { value: 'all', label: 'Tất cả khối' },
    ...QUESTION_CATEGORY_OPTIONS,
];

// Bộ lọc trạng thái: mặc định hiển thị câu hỏi đang hoạt động.
const STATUS_FILTERS = QUESTION_STATUS_OPTIONS;

// Bộ lọc chuyên đề (chỉ áp dụng cho câu hỏi trắc nghiệm).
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

// Bộ lọc sắp xếp
const SORT_OPTIONS = [
    { value: 'newest', label: 'Mới nhất' },
    { value: 'most_used', label: '🔥 Dùng nhiều' },
    { value: 'least_used', label: '⚠ Chưa dùng' },
    { value: 'law_updating', label: '⚠ Sắp cập nhật' },
    { value: 'priority', label: '★ Ưu tiên' },
    { value: 'duplicate_content', label: '⧉ Trùng câu hỏi' },
];

const QuestionList = ({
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
    const { user } = useAuth();
    const [filterType, setFilterType] = useState('all');
    const [filterCategory, setFilterCategory] = useState('all');
    const [filterTopicNumber, setFilterTopicNumber] = useState('all');
    const [filterStatus, setFilterStatus] = useState('active');
    const [sortBy, setSortBy] = useState('newest');
    const { searchTerm, setSearchTerm, debouncedSearchTerm } = useSearch();
    const [selectedQuestion, setSelectedQuestion] = useState(null);
    const [currentPage, setCurrentPage] = useState(1);
    const [isImportOpen, setIsImportOpen] = useState(false);
    const [importPreviewResult, setImportPreviewResult] = useState(null);
    const [importCommitResult, setImportCommitResult] = useState(null);
    const [isImporting, setIsImporting] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [isQuickTopicModalOpen, setIsQuickTopicModalOpen] = useState(false);
    const [isQuickStatusModalOpen, setIsQuickStatusModalOpen] = useState(false);
    const [isBulkUpdatingTopic, setIsBulkUpdatingTopic] = useState(false);
    const [isBulkUpdatingStatus, setIsBulkUpdatingStatus] = useState(false);
    const [isBulkDeletingTopic, setIsBulkDeletingTopic] = useState(false);
    const [isDataActionsMenuOpen, setIsDataActionsMenuOpen] = useState(false);
    const dataActionsMenuRef = useRef(null);
    const ITEMS_PER_PAGE = 15;
    const canExportQuestions = Array.isArray(user?.roles) && user.roles.includes('admin');

    const normalizedSearch = normalizeSpaces(debouncedSearchTerm).toLowerCase();
    const getSortButtonClass = (option) => {
        if (sortBy !== option.value) return '';
        return ['is-active', option.desktopActiveClass || ''].join(' ').trim();
    };
    const getMobileSortButtonClass = (option) => {
        if (sortBy === option.value) return option.mobileActiveClass || 'btn-primary';
        return option.mobileInactiveClass || 'btn-outline-secondary';
    };

    // Chuẩn hóa category để so sánh
    const normalizeCategory = (catValue) => {
        if (!catValue) return '';
        const lower = catValue.toLowerCase();
        if (lower.includes('cơ sở') || lower === 'co-so' || lower === 'co_so') return 'CO_SO';
        if (lower.includes('chuyên môn') || lower === 'chuyen-mon' || lower === 'chuyen_mon') return 'CHUYEN_MON';
        return lower;
    };

    const getDuplicateScopeKey = (question) => {
        const normalizedCategory = normalizeCategory(question?.category);
        const questionType = sanitizeQuestionType(question?.type);
        const duplicateKey = buildQuestionDuplicateKey(question);
        if (!duplicateKey) return '';
        return `${questionType}::${normalizedCategory}::${duplicateKey}`;
    };

    const sanitizeQuestionType = (value) => {
        if (value === 'essay') return 'essay';
        return 'multiple-choice';
    };

    // Chuẩn hóa trạng thái để luôn lọc đúng với dữ liệu cũ/mới.
    const normalizeQuestionStatus = (value) => {
        const normalizedValue = String(value || '').trim().toLowerCase();
        if (normalizedValue === 'inactive') return 'inactive';
        if (normalizedValue === 'outdate' || normalizedValue === 'out_date') return 'outDate';
        return 'active';
    };

    // Chuẩn hóa giá trị chuyên đề từ UI để dùng chung cho mọi nhánh lọc.
    const selectedTopicNumber = Number.isInteger(Number.parseInt(filterTopicNumber, 10))
        ? Number.parseInt(filterTopicNumber, 10)
        : null;
    const parseTopicNumberFromQuestion = (question) => {
        const parsedTopicNumber = Number.parseInt(question?.topicNumber, 10);
        return Number.isInteger(parsedTopicNumber) ? parsedTopicNumber : null;
    };

    // Tạo tập key trùng trong đúng phạm vi lọc loại/lĩnh vực hiện tại.
    const duplicateContentKeys = useMemo(() => {
        const keyToIdSetMap = new Map();

        questions.forEach((question) => {
            const questionType = sanitizeQuestionType(question?.type);
            const normalizedCategory = normalizeCategory(question?.category);

            if (filterType !== 'all' && questionType !== filterType) return;
            if (filterCategory !== 'all' && normalizedCategory !== filterCategory) return;
            if (selectedTopicNumber !== null) {
                if (questionType !== 'multiple-choice') return;
                if (parseTopicNumberFromQuestion(question) !== selectedTopicNumber) return;
            }
            if (normalizeQuestionStatus(question?.status) !== filterStatus) return;
            if (normalizedSearch) {
                const content = normalizeSpaces(question.content || '').toLowerCase();
                if (!content.includes(normalizedSearch)) return;
            }

            const scopedKey = getDuplicateScopeKey(question);
            if (!scopedKey) return;
            const normalizedId = String(question?.id || '').trim();
            if (!normalizedId) return;

            if (!keyToIdSetMap.has(scopedKey)) {
                keyToIdSetMap.set(scopedKey, new Set());
            }
            keyToIdSetMap.get(scopedKey).add(normalizedId);
        });

        const duplicatedKeys = new Set();
        keyToIdSetMap.forEach((idSet, key) => {
            if (idSet.size > 1) {
                duplicatedKeys.add(key);
            }
        });

        return duplicatedKeys;
    }, [questions, filterType, filterCategory, filterStatus, normalizedSearch, selectedTopicNumber]);

    // Lọc câu hỏi theo các điều kiện
    const filteredQuestions = useMemo(() => {
        return questions.filter((question) => {
            const usageCount = Array.isArray(question.usedInExams) ? question.usedInExams.length : 0;
            const normalizedContentKey = getDuplicateScopeKey(question);

            // Lọc theo loại
            if (filterType !== 'all' && sanitizeQuestionType(question.type) !== filterType) return false;

            // Lọc theo lĩnh vực
            if (filterCategory !== 'all') {
                const qCategory = normalizeCategory(question.category);
                if (qCategory !== filterCategory) return false;
            }

            // Lọc theo chuyên đề (chỉ áp dụng cho câu hỏi trắc nghiệm)
            if (selectedTopicNumber !== null) {
                if (sanitizeQuestionType(question.type) !== 'multiple-choice') return false;
                if (parseTopicNumberFromQuestion(question) !== selectedTopicNumber) return false;
            }

            // Lọc theo từ khóa tìm kiếm
            if (normalizedSearch) {
                const content = normalizeSpaces(question.content || '').toLowerCase();
                if (!content.includes(normalizedSearch)) return false;
            }

            // Lọc theo trạng thái nghiệp vụ của câu hỏi.
            if (normalizeQuestionStatus(question?.status) !== filterStatus) return false;

            // Lọc theo trạng thái đặc biệt
            if (sortBy === 'law_updating' && !question.isLawUpdating) return false;
            if (sortBy === 'priority' && !question.isPriority) return false;
            if (sortBy === 'most_used' && usageCount === 0) return false;
            if (sortBy === 'least_used' && usageCount > 0) return false;
            if (sortBy === 'duplicate_content' && !duplicateContentKeys.has(normalizedContentKey)) return false;

            return true;
        }).sort((a, b) => {
            if (sortBy === 'newest' || sortBy === 'law_updating' || sortBy === 'priority' || sortBy === 'duplicate_content') {
                return new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt);
            }

            const countA = Array.isArray(a.usedInExams) ? a.usedInExams.length : 0;
            const countB = Array.isArray(b.usedInExams) ? b.usedInExams.length : 0;

            if (sortBy === 'most_used') {
                const usageDelta = countB - countA;
                if (usageDelta !== 0) return usageDelta;
                return new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt);
            }
            if (sortBy === 'least_used') {
                const usageDelta = countA - countB;
                if (usageDelta !== 0) return usageDelta;
                return new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt);
            }
            return 0;
        });
    }, [questions, filterType, filterCategory, filterStatus, sortBy, normalizedSearch, duplicateContentKeys, selectedTopicNumber]);

    const quickTopicCandidateQuestions = useMemo(() => (
        filteredQuestions.filter((question) => sanitizeQuestionType(question?.type) === 'multiple-choice')
    ), [filteredQuestions]);
    const quickStatusCandidateQuestions = useMemo(() => (
        filteredQuestions
            .filter((question) => sanitizeQuestionType(question?.type) === 'multiple-choice')
            .map((question) => ({
                ...question,
                status: normalizeQuestionStatus(question?.status),
            }))
    ), [filteredQuestions]);
    // Danh sách dùng cho thao tác xóa nhanh theo chuyên đề đang chọn.
    const bulkDeleteTopicCandidates = useMemo(() => {
        if (selectedTopicNumber === null) return [];
        return filteredQuestions.filter((question) => (
            sanitizeQuestionType(question?.type) === 'multiple-choice'
            && parseTopicNumberFromQuestion(question) === selectedTopicNumber
        ));
    }, [filteredQuestions, selectedTopicNumber]);

    // Reset trang khi filter thay đổi
    useEffect(() => {
        setCurrentPage(1);
    }, [filterType, filterCategory, filterTopicNumber, filterStatus, sortBy, debouncedSearchTerm, questions]);

    useEffect(() => {
        if (!isDataActionsMenuOpen) return undefined;

        // Đóng menu khi người dùng bấm ra ngoài hoặc nhấn Escape để tránh trạng thái treo menu.
        const handleCloseByOutside = (event) => {
            if (dataActionsMenuRef.current && !dataActionsMenuRef.current.contains(event.target)) {
                setIsDataActionsMenuOpen(false);
            }
        };
        const handleCloseByEscape = (event) => {
            if (event.key === 'Escape') {
                setIsDataActionsMenuOpen(false);
            }
        };

        document.addEventListener('mousedown', handleCloseByOutside);
        document.addEventListener('keydown', handleCloseByEscape);
        return () => {
            document.removeEventListener('mousedown', handleCloseByOutside);
            document.removeEventListener('keydown', handleCloseByEscape);
        };
    }, [isDataActionsMenuOpen]);

    // Phân trang
    const totalPages = Math.ceil(filteredQuestions.length / ITEMS_PER_PAGE);
    const paginatedQuestions = filteredQuestions.slice(
        (currentPage - 1) * ITEMS_PER_PAGE,
        currentPage * ITEMS_PER_PAGE
    );
    const totalQuestionsCount = Array.isArray(questions) ? questions.length : 0;
    const filteredQuestionsCount = filteredQuestions.length;

    const handlePageChange = (page) => {
        if (page >= 1 && page <= totalPages) {
            setCurrentPage(page);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };

    const handleCloseModal = () => setSelectedQuestion(null);

    const handleRefreshClick = () => {
        if (typeof onRefresh === 'function') {
            onRefresh();
        }
    };

    const handleOpenImport = () => {
        setImportPreviewResult(null);
        setImportCommitResult(null);
        setIsImportOpen(true);
    };

    const handleExportQuestions = async () => {
        setIsExporting(true);
        try {
            await downloadAllQuestionsExport();
            toast.success('Đã xuất file Excel câu hỏi.');
        } catch (error) {
            toast.error(error.message || 'Không thể xuất file Excel câu hỏi.');
        } finally {
            setIsExporting(false);
        }
    };

    const handleImportPreview = async (file, category, sheetName = '') => {
        if (!file) {
            toast.error('Vui lòng chọn file để import.');
            return;
        }

        setIsImporting(true);
        try {
            const payload = await importQuestionsFromSpreadsheet(file, category, sheetName);
            const data = payload?.data || payload;
            setImportPreviewResult(data);
            setImportCommitResult(null);

            const summary = data?.summary || {};
            const savable = Number(summary.savable ?? summary.valid ?? 0);
            const warnings = Number(summary.warnings || 0);
            toast.success(`Quét xong: ${savable} có thể lưu, ${warnings} cảnh báo, ${summary.errors || 0} lỗi.`);
        } catch (error) {
            toast.error(error.message || 'Không thể quét file import.');
        } finally {
            setIsImporting(false);
        }
    };

    const handleImportConfirm = async (previewId, category) => {
        if (!previewId) {
            toast.error('Thiếu mã phiên quét import.');
            return;
        }

        setIsImporting(true);
        try {
            const payload = await confirmQuestionsImport(previewId, category);
            const data = payload?.data || payload;
            setImportCommitResult(data);

            if (typeof onRefresh === 'function') {
                onRefresh();
            }

            const summary = data?.summary || {};
            const queued = Number(summary.queued || 0);
            const imported = Number(summary.imported || 0);
            const created = Number(summary.created || 0);
            const updated = Number(summary.updated || 0);
            if (queued > 0) {
                toast.success(`Đã gửi duyệt: ${queued} câu, ${summary.warnings || 0} cảnh báo, ${summary.errors || 0} lỗi.`);
            } else {
                toast.success(`Lưu xong: ${imported} câu (mới ${created}, cập nhật ${updated}), ${summary.warnings || 0} cảnh báo, ${summary.errors || 0} lỗi.`);
            }
        } catch (error) {
            toast.error(error.message || 'Không thể lưu dữ liệu import.');
        } finally {
            setIsImporting(false);
        }
    };

    const handleBulkTopicUpdate = async ({ questionIds, topicNumber }) => {
        if (typeof onBulkUpdateTopic !== 'function') return;

        setIsBulkUpdatingTopic(true);
        try {
            await onBulkUpdateTopic({ questionIds, topicNumber });
            setIsQuickTopicModalOpen(false);
        } finally {
            setIsBulkUpdatingTopic(false);
        }
    };
    const handleBulkStatusUpdate = async ({ questionIds, status }) => {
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
        if (typeof onBulkDeleteByTopic !== 'function') return;
        if (selectedTopicNumber === null) return;
        if (bulkDeleteTopicCandidates.length === 0) return;

        // Luôn gửi danh sách id đã lọc theo chuyên đề để backend xử lý theo một request nhóm.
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

    // State cho mobile drawer
    const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);

    // Tập trung các thao tác dữ liệu vào cùng một danh sách để dùng chung cho menu desktop.
    const questionDataActions = [
        {
            key: 'import',
            label: 'Import Excel',
            icon: <FiUploadCloud />,
            disabled: false,
            onClick: handleOpenImport,
        },
        ...(canExportQuestions ? [{
            key: 'export',
            label: isExporting ? 'Đang xuất...' : 'Export Excel',
            icon: <FiDownload />,
            disabled: isExporting,
            onClick: handleExportQuestions,
        }] : []),
        {
            key: 'bulk-topic',
            label: 'Cập nhật chuyên đề nhanh',
            icon: <FiEdit2 />,
            disabled: quickTopicCandidateQuestions.length === 0 || isBulkUpdatingTopic,
            onClick: () => setIsQuickTopicModalOpen(true),
        },
        {
            key: 'bulk-status',
            label: 'Cập nhật trạng thái nhanh',
            icon: <FiEdit2 />,
            disabled: quickStatusCandidateQuestions.length === 0 || isBulkUpdatingStatus,
            onClick: () => setIsQuickStatusModalOpen(true),
        },
        {
            key: 'bulk-delete-topic',
            label: selectedTopicNumber === null
                ? 'Chọn chuyên đề để xóa nhanh'
                : (
                    isBulkDeletingTopic
                        ? 'Đang gửi yêu cầu xóa...'
                        : `Xóa theo chuyên đề ${selectedTopicNumber} (${bulkDeleteTopicCandidates.length})`
                ),
            icon: <FiTrash2 />,
            disabled: (
                selectedTopicNumber === null
                || bulkDeleteTopicCandidates.length === 0
                || isBulkDeletingTopic
            ),
            onClick: handleBulkDeleteByTopic,
        },
    ];

    const handleDataActionClick = async (actionHandler) => {
        setIsDataActionsMenuOpen(false);
        if (typeof actionHandler === 'function') {
            await actionHandler();
        }
    };

    return (
        <div className="question-list-shell container py-4">
            {/* Header */}
            <div className="question-list-header">
                <div className="question-list-title">
                    <h2>Ngân hàng câu hỏi</h2>
                    <p className="text-muted mb-0">
                        Quản lý và tìm kiếm câu hỏi trắc nghiệm &amp; tự luận dễ dàng.
                    </p>
                </div>

                {/* Thanh công cụ */}
                <div className="question-list-toolbar">
                    <div className="toolbar-top-row">
                        <div className="filters-group">
                            {/* Filter theo loại */}
                            <div className="question-type-filter" role="group">
                                {QUESTION_TYPE_FILTERS.map((option) => (
                                    <button
                                        key={option.value}
                                        type="button"
                                        className={`question-type-filter__btn ${filterType === option.value ? 'is-active' : ''}`}
                                        onClick={() => setFilterType(option.value)}
                                    >
                                        {option.label}
                                    </button>
                                ))}
                            </div>

                            {/* Filter theo lĩnh vực */}
                            <div className="category-filter" role="group">
                                {CATEGORY_FILTERS.map((option) => (
                                    <button
                                        key={option.value}
                                        type="button"
                                        className={`category-filter__btn ${filterCategory === option.value ? 'is-active' : ''}`}
                                        onClick={() => setFilterCategory(option.value)}
                                    >
                                        {option.label}
                                    </button>
                                ))}
                            </div>

                            <div className="question-type-filter" role="group" aria-label="Lọc trạng thái">
                                {STATUS_FILTERS.map((option) => (
                                    <button
                                        key={option.value}
                                        type="button"
                                        className={`question-type-filter__btn ${filterStatus === option.value ? 'is-active' : ''}`}
                                        onClick={() => setFilterStatus(option.value)}
                                    >
                                        {option.label}
                                    </button>
                                ))}
                            </div>

                            <label className="topic-number-filter">
                                <span className="topic-number-filter__label">Chuyên đề</span>
                                <select
                                    className="topic-number-filter__select"
                                    value={filterTopicNumber}
                                    onChange={(event) => setFilterTopicNumber(event.target.value)}
                                >
                                    {TOPIC_NUMBER_FILTERS.map((option) => (
                                        <option key={option.value} value={option.value}>
                                            {option.label}
                                        </option>
                                    ))}
                                </select>
                            </label>

                        </div>

                        <div className="actions-group">
                            <div className="question-data-actions-menu" ref={dataActionsMenuRef}>
                                <button
                                    type="button"
                                    className="btn btn-outline-primary question-data-actions-menu__trigger"
                                    onClick={() => setIsDataActionsMenuOpen((prev) => !prev)}
                                    aria-expanded={isDataActionsMenuOpen}
                                    aria-haspopup="menu"
                                >
                                    <FiUploadCloud />
                                    Công cụ dữ liệu
                                    <FiChevronDown className={`question-data-actions-menu__chevron ${isDataActionsMenuOpen ? 'is-open' : ''}`} />
                                </button>

                                {isDataActionsMenuOpen && (
                                    <div className="question-data-actions-menu__dropdown" role="menu">
                                        {questionDataActions.map((action) => (
                                            <button
                                                key={action.key}
                                                type="button"
                                                role="menuitem"
                                                className="question-data-actions-menu__item"
                                                onClick={() => handleDataActionClick(action.onClick)}
                                                disabled={action.disabled}
                                            >
                                                {action.icon}
                                                {action.label}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <button
                                type="button"
                                className="btn btn-primary question-create-btn"
                                onClick={() => navigate('/questions/create')}
                            >
                                + Thêm câu hỏi
                            </button>
                        </div>
                    </div>

                    {/* Hàng giữa: Sắp xếp */}
                    <div className="toolbar-middle-row">
                        <div className="sort-filter-group" role="group">
                            {SORT_OPTIONS.map((option) => (
                                <button
                                    key={option.value}
                                    type="button"
                                    className={`sort-filter__btn ${getSortButtonClass(option)}`}
                                    onClick={() => setSortBy(option.value)}
                                >
                                    {option.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Hàng dưới: Ô tìm kiếm */}
                    <div className="toolbar-bottom-row">
                        <div className="toolbar-search-group">
                            <SearchInput
                                className="question-search-box"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                placeholder="Tìm kiếm nội dung câu hỏi..."
                            />
                            <button
                                type="button"
                                className={`question-refresh-btn ${isRefreshing ? 'spinning' : ''}`}
                                onClick={handleRefreshClick}
                                disabled={isRefreshing}
                                title="Làm mới danh sách"
                            >
                                <FiRefreshCw />
                            </button>
                        </div>
                    </div>

                    <div className="toolbar-count-row">
                        <div className="question-count-label" aria-live="polite">
                            Kết quả lọc: <strong>{filteredQuestionsCount}</strong> / {totalQuestionsCount} câu hỏi
                        </div>
                    </div>
                </div>
            </div>

            {/* Mobile Actions FAB */}
            <MobileFab
                onClick={() => setIsMobileFilterOpen(true)}
                icon={<FiSearch />}
                title="Menu quản lý"
            />

            {/* Mobile Filter Drawer */}
            <MobileDrawer
                isOpen={isMobileFilterOpen}
                onClose={() => setIsMobileFilterOpen(false)}
                title="Bộ lọc & Tìm kiếm"
            >
                <div className="drawer-section">
                    <label>Tìm kiếm câu hỏi</label>
                    <SearchInput
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Nội dung câu hỏi..."
                    />
                </div>

                <div className="drawer-section">
                    <label>Loại câu hỏi</label>
                    <div className="d-flex flex-wrap gap-2">
                        {QUESTION_TYPE_FILTERS.map((option) => (
                            <button
                                key={option.value}
                                className={`btn btn-sm ${filterType === option.value ? 'btn-primary' : 'btn-outline-secondary'}`}
                                onClick={() => setFilterType(option.value)}
                            >
                                {option.label}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="drawer-section">
                    <label>Lĩnh vực / Nhóm</label>
                    <div className="d-flex flex-wrap gap-2">
                        {CATEGORY_FILTERS.map((option) => (
                            <button
                                key={option.value}
                                className={`btn btn-sm ${filterCategory === option.value ? 'btn-primary' : 'btn-outline-secondary'}`}
                                onClick={() => setFilterCategory(option.value)}
                            >
                                {option.label}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="drawer-section">
                    <label>Trạng thái</label>
                    <div className="d-flex flex-wrap gap-2">
                        {STATUS_FILTERS.map((option) => (
                            <button
                                key={option.value}
                                className={`btn btn-sm ${filterStatus === option.value ? 'btn-primary' : 'btn-outline-secondary'}`}
                                onClick={() => setFilterStatus(option.value)}
                            >
                                {option.label}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="drawer-section">
                    <label>Chuyên đề</label>
                    <div className="d-flex flex-wrap gap-2">
                        {TOPIC_NUMBER_FILTERS.map((option) => (
                            <button
                                key={option.value}
                                className={`btn btn-sm ${filterTopicNumber === option.value ? 'btn-primary' : 'btn-outline-secondary'}`}
                                onClick={() => setFilterTopicNumber(option.value)}
                            >
                                {option.label}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="drawer-section">
                    <label>Sắp xếp & Bộ lọc khác</label>
                    <div className="d-flex flex-wrap gap-2">
                        {SORT_OPTIONS.map((option) => (
                            <button
                                key={option.value}
                                className={`btn btn-sm ${getMobileSortButtonClass(option)}`}
                                onClick={() => setSortBy(option.value)}
                            >
                                {option.label}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="drawer-actions">
                    <button
                        className="btn btn-primary w-100 mb-2"
                        onClick={() => {
                            navigate('/questions/create');
                            setIsMobileFilterOpen(false);
                        }}
                    >
                        + Thêm câu hỏi mới
                    </button>

                    <details className="question-mobile-data-tools mb-2">
                        <summary>Công cụ dữ liệu</summary>
                        <div className="question-mobile-data-tools__list">
                            {questionDataActions.map((action) => (
                                <button
                                    key={action.key}
                                    type="button"
                                    className="btn btn-outline-primary w-100 mb-2"
                                    onClick={async () => {
                                        await handleDataActionClick(action.onClick);
                                        setIsMobileFilterOpen(false);
                                    }}
                                    disabled={action.disabled}
                                >
                                    {action.icon} {action.label}
                                </button>
                            ))}
                        </div>
                    </details>

                    <button className="drawer-btn refresh text-center justify-content-center" onClick={() => {
                        handleRefreshClick();
                        setIsMobileFilterOpen(false);
                    }}>
                        <FiRefreshCw className={isRefreshing ? 'spin-icon' : ''} /> Làm mới danh sách
                    </button>
                </div>
            </MobileDrawer>

            {/* Danh sách câu hỏi */}
            {paginatedQuestions.length === 0 && <EmptyState message="Không tìm thấy câu hỏi nào" />}

            {paginatedQuestions.map((question, index) => (
                <QuestionListItem
                    key={question.id}
                    index={(currentPage - 1) * ITEMS_PER_PAGE + index}
                    question={question}
                    onEdit={onEdit}
                    onDelete={onDelete}
                    onPreview={setSelectedQuestion}
                    isBusy={busyQuestionId === question.id}
                />
            ))}

            {/* Phân trang */}
            <Pagination
                total={filteredQuestions.length}
                page={currentPage}
                limit={ITEMS_PER_PAGE}
                onPageChange={handlePageChange}
            />

            {/* Modal xem trước */}
            {selectedQuestion && (
                <QuestionPreviewModal
                    question={selectedQuestion}
                    onClose={handleCloseModal}
                />
            )}

            <QuestionImportModal
                isOpen={isImportOpen}
                onClose={() => setIsImportOpen(false)}
                onPreview={handleImportPreview}
                onConfirm={handleImportConfirm}
                isLoading={isImporting}
                previewResult={importPreviewResult}
                commitResult={importCommitResult}
                onResetResult={() => {
                    setImportPreviewResult(null);
                    setImportCommitResult(null);
                }}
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

QuestionList.propTypes = {
    questions: PropTypes.array.isRequired,
    onEdit: PropTypes.func.isRequired,
    onDelete: PropTypes.func.isRequired,
    onRefresh: PropTypes.func,
    onBulkUpdateTopic: PropTypes.func,
    onBulkUpdateStatus: PropTypes.func,
    onBulkDeleteByTopic: PropTypes.func,
    busyQuestionId: PropTypes.string,
    isRefreshing: PropTypes.bool,
};

export default QuestionList;

