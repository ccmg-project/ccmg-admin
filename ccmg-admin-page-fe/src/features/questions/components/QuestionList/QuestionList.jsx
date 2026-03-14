// Component danh sách câu hỏi - có lọc, tìm kiếm và phân trang
import React, { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { useNavigate } from 'react-router-dom';
import 'bootstrap/dist/css/bootstrap.min.css';
import { FiSearch, FiRefreshCw } from 'react-icons/fi';
import SearchInput from '../../../../components/common/SearchInput';
import useSearch from '../../../../hooks/useSearch';
import { normalizeSpaces } from '../../../../utils/stringUtils';
import './QuestionList.css';
import QuestionListItem from './QuestionListItem';
import QuestionPreviewModal from './QuestionPreviewModal';
import EmptyState from './EmptyState';
import Pagination from '../../../../components/common/Pagination';
import MobileDrawer from '../../../../components/common/MobileDrawer';
import MobileFab from '../../../../components/common/MobileFab';

// Bộ lọc loại câu hỏi
const QUESTION_TYPE_FILTERS = [
    { value: 'all', label: 'Tất cả' },
    { value: 'multiple-choice', label: 'Trắc nghiệm' },
    { value: 'essay', label: 'Tự luận' },
];

// Bộ lọc lĩnh vực
const CATEGORY_FILTERS = [
    { value: 'all', label: 'Tất cả khối' },
    { value: 'CO_SO', label: 'Cơ sở' },
    { value: 'CHUYEN_MON', label: 'Chuyên môn' },
];

// Bộ lọc sắp xếp
const SORT_OPTIONS = [
    { value: 'newest', label: 'Mới nhất' },
    { value: 'most_used', label: '🔥 Dùng nhiều' },
    { value: 'least_used', label: '⚠ Chưa dùng' },
    { value: 'law_updating', label: '⚠ Sắp cập nhật' },
    { value: 'priority', label: '★ Ưu tiên' },
];

const QuestionList = ({
    questions,
    onEdit,
    onDelete,
    onRefresh,
    busyQuestionId,
    isRefreshing,
}) => {
    const navigate = useNavigate();
    const [filterType, setFilterType] = useState('all');
    const [filterCategory, setFilterCategory] = useState('all');
    const [sortBy, setSortBy] = useState('newest');
    const { searchTerm, setSearchTerm, debouncedSearchTerm } = useSearch();
    const [selectedQuestion, setSelectedQuestion] = useState(null);
    const [currentPage, setCurrentPage] = useState(1);
    const ITEMS_PER_PAGE = 15;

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

    // Lọc câu hỏi theo các điều kiện
    const filteredQuestions = useMemo(() => {
        return questions.filter((question) => {
            const usageCount = Array.isArray(question.usedInExams) ? question.usedInExams.length : 0;

            // Lọc theo loại
            if (filterType !== 'all' && question.type !== filterType) return false;

            // Lọc theo lĩnh vực
            if (filterCategory !== 'all') {
                const qCategory = normalizeCategory(question.category);
                if (qCategory !== filterCategory) return false;
            }

            // Lọc theo từ khóa tìm kiếm
            if (normalizedSearch) {
                const content = normalizeSpaces(question.content || '').toLowerCase();
                if (!content.includes(normalizedSearch)) return false;
            }

            // Lọc theo trạng thái đặc biệt
            if (sortBy === 'law_updating' && !question.isLawUpdating) return false;
            if (sortBy === 'priority' && !question.isPriority) return false;
            if (sortBy === 'most_used' && usageCount === 0) return false;
            if (sortBy === 'least_used' && usageCount > 0) return false;

            return true;
        }).sort((a, b) => {
            if (sortBy === 'newest' || sortBy === 'law_updating' || sortBy === 'priority') {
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
    }, [questions, filterType, filterCategory, sortBy, normalizedSearch]);

    // Reset trang khi filter thay đổi
    React.useEffect(() => {
        setCurrentPage(1);
    }, [filterType, filterCategory, sortBy, debouncedSearchTerm, questions]);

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

    // State cho mobile drawer
    const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);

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

                        </div>

                        <div className="actions-group">
                            <button
                                type="button"
                                className={`question-refresh-btn ${isRefreshing ? 'spinning' : ''}`}
                                onClick={handleRefreshClick}
                                disabled={isRefreshing}
                                title="Làm mới danh sách"
                            >
                                <FiRefreshCw />
                            </button>

                            <button
                                type="button"
                                className="btn btn-primary"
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
                        <SearchInput
                            className="question-search-box"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Tìm kiếm nội dung câu hỏi..."
                        />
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
        </div>
    );
};

QuestionList.propTypes = {
    questions: PropTypes.array.isRequired,
    onEdit: PropTypes.func.isRequired,
    onDelete: PropTypes.func.isRequired,
    onRefresh: PropTypes.func,
    busyQuestionId: PropTypes.string,
    isRefreshing: PropTypes.bool,
};

export default QuestionList;

