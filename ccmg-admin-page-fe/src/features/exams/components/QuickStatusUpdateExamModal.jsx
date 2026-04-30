import React, { useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { FiCheckSquare, FiSquare, FiX } from 'react-icons/fi';
import SearchInput from '../../../components/common/SearchInput';
import { normalizeSpaces } from '../../../utils/stringUtils';
import { EXAM_STATUS_OPTIONS, EXAM_STATUS_LABEL_MAP } from '../constants';
import '../../questions/components/QuestionList/QuickTopicUpdateModal.css';

const ITEMS_PER_PAGE = 20;
const VALID_STATUS_SET = new Set(EXAM_STATUS_OPTIONS.map((item) => item.value));

const normalizeStatusValue = (value) => {
    const normalized = String(value || '').trim();
    return VALID_STATUS_SET.has(normalized) ? normalized : null;
};

const QuickStatusUpdateExamModal = ({
    isOpen,
    exams,
    isSubmitting,
    onClose,
    onSubmit,
}) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedIds, setSelectedIds] = useState(new Set());
    const [status, setStatus] = useState('active');
    const [currentPage, setCurrentPage] = useState(1);

    useEffect(() => {
        // Đóng modal thì reset toàn bộ state để lần mở sau luôn sạch dữ liệu thao tác.
        if (!isOpen) {
            setSearchTerm('');
            setSelectedIds(new Set());
            setStatus('active');
            setCurrentPage(1);
        }
    }, [isOpen]);

    const normalizedSearch = normalizeSpaces(searchTerm).toLowerCase();
    const filteredExams = useMemo(() => {
        const sourceList = Array.isArray(exams) ? exams : [];
        if (!normalizedSearch) return sourceList;
        return sourceList.filter((exam) => {
            const name = normalizeSpaces(exam?.name || '').toLowerCase();
            const category = normalizeSpaces(exam?.category || '').toLowerCase();
            return name.includes(normalizedSearch) || category.includes(normalizedSearch);
        });
    }, [exams, normalizedSearch]);

    useEffect(() => {
        setCurrentPage(1);
    }, [normalizedSearch, isOpen]);

    const totalPages = Math.max(1, Math.ceil(filteredExams.length / ITEMS_PER_PAGE));
    const page = Math.min(currentPage, totalPages);
    const paginatedExams = filteredExams.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);
    const selectedCount = selectedIds.size;
    const isAllFilteredSelected = filteredExams.length > 0
        && filteredExams.every((exam) => selectedIds.has(String(exam?.id || '').trim()));

    const handleToggleExam = (examId) => {
        const normalizedId = String(examId || '').trim();
        if (!normalizedId) return;

        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(normalizedId)) {
                next.delete(normalizedId);
            } else {
                next.add(normalizedId);
            }
            return next;
        });
    };

    const handleToggleSelectAllFiltered = () => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (isAllFilteredSelected) {
                // Chỉ bỏ chọn trên tập kết quả đã lọc để tránh ảnh hưởng nhóm đã chọn khác bộ lọc.
                filteredExams.forEach((exam) => {
                    next.delete(String(exam?.id || '').trim());
                });
                return next;
            }

            filteredExams.forEach((exam) => {
                const id = String(exam?.id || '').trim();
                if (id) next.add(id);
            });
            return next;
        });
    };

    const handleSubmit = async () => {
        const normalizedStatus = normalizeStatusValue(status);
        if (selectedCount === 0 || !normalizedStatus || typeof onSubmit !== 'function') return;

        await onSubmit({
            examIds: Array.from(selectedIds),
            status: normalizedStatus,
        });
    };

    const formatStatusLabel = (value) => {
        const normalizedStatus = normalizeStatusValue(value);
        return EXAM_STATUS_LABEL_MAP[normalizedStatus] || 'Active';
    };

    if (!isOpen) return null;

    return (
        <div className="quick-topic-modal__overlay" onClick={onClose}>
            <div className="quick-topic-modal__container" onClick={(event) => event.stopPropagation()}>
                <div className="quick-topic-modal__header">
                    <div>
                        <h3>Cập nhật nhanh trạng thái bộ đề</h3>
                        <p>
                            Chọn các bộ đề cần cập nhật và gán lại trạng thái đồng loạt.
                        </p>
                    </div>
                    <button
                        type="button"
                        className="quick-topic-modal__close-btn"
                        onClick={onClose}
                        disabled={isSubmitting}
                        aria-label="Đóng"
                    >
                        <FiX />
                    </button>
                </div>

                <div className="quick-topic-modal__controls">
                    <SearchInput
                        value={searchTerm}
                        onChange={(event) => setSearchTerm(event.target.value)}
                        placeholder="Tìm kiếm bộ đề..."
                    />
                    <select
                        className="form-select quick-topic-modal__topic-select"
                        value={status}
                        onChange={(event) => setStatus(event.target.value)}
                        disabled={isSubmitting}
                    >
                        {EXAM_STATUS_OPTIONS.map((item) => (
                            <option key={item.value} value={item.value}>
                                {item.label}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="quick-topic-modal__summary">
                    <button
                        type="button"
                        className="quick-topic-modal__select-all-btn"
                        onClick={handleToggleSelectAllFiltered}
                        disabled={filteredExams.length === 0 || isSubmitting}
                    >
                        {isAllFilteredSelected ? <FiCheckSquare /> : <FiSquare />}
                        {isAllFilteredSelected
                            ? `Bỏ chọn tất cả kết quả (${filteredExams.length})`
                            : `Chọn tất cả kết quả (${filteredExams.length})`}
                    </button>
                    <span>
                        Đã chọn: <strong>{selectedCount}</strong>
                    </span>
                </div>

                <div className="quick-topic-modal__list">
                    {paginatedExams.length === 0 && (
                        <div className="quick-topic-modal__empty">
                            Không có bộ đề phù hợp với điều kiện tìm kiếm.
                        </div>
                    )}

                    {paginatedExams.map((exam) => {
                        const normalizedId = String(exam?.id || '').trim();
                        const isSelected = selectedIds.has(normalizedId);
                        return (
                            <button
                                key={normalizedId}
                                type="button"
                                className={`quick-topic-modal__item ${isSelected ? 'is-selected' : ''}`}
                                onClick={() => handleToggleExam(normalizedId)}
                                disabled={isSubmitting}
                            >
                                <span className="quick-topic-modal__item-check">
                                    {isSelected ? <FiCheckSquare /> : <FiSquare />}
                                </span>
                                <span className="quick-topic-modal__item-content">
                                    <span className="quick-topic-modal__item-text">{exam?.name || ''}</span>
                                    <span className="quick-topic-modal__item-meta">
                                        ID: {normalizedId} · {formatStatusLabel(exam?.status)}
                                    </span>
                                </span>
                            </button>
                        );
                    })}
                </div>

                {totalPages > 1 && (
                    <div className="quick-topic-modal__pagination">
                        <button
                            type="button"
                            className="page-btn"
                            disabled={page <= 1 || isSubmitting}
                            onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                        >
                            Trước
                        </button>
                        <span>
                            Trang {page}/{totalPages}
                        </span>
                        <button
                            type="button"
                            className="page-btn"
                            disabled={page >= totalPages || isSubmitting}
                            onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                        >
                            Sau
                        </button>
                    </div>
                )}

                <div className="quick-topic-modal__footer">
                    <button
                        type="button"
                        className="btn btn-outline-secondary"
                        onClick={onClose}
                        disabled={isSubmitting}
                    >
                        Đóng
                    </button>
                    <button
                        type="button"
                        className="btn btn-primary"
                        onClick={handleSubmit}
                        disabled={isSubmitting || selectedCount === 0 || !normalizeStatusValue(status)}
                    >
                        {isSubmitting ? 'Đang xử lý...' : 'Cập nhật trạng thái'}
                    </button>
                </div>
            </div>
        </div>
    );
};

QuickStatusUpdateExamModal.propTypes = {
    isOpen: PropTypes.bool,
    exams: PropTypes.arrayOf(PropTypes.shape({
        id: PropTypes.string,
        name: PropTypes.string,
        category: PropTypes.string,
        status: PropTypes.string,
    })),
    isSubmitting: PropTypes.bool,
    onClose: PropTypes.func.isRequired,
    onSubmit: PropTypes.func.isRequired,
};

QuickStatusUpdateExamModal.defaultProps = {
    isOpen: false,
    exams: [],
    isSubmitting: false,
};

export default QuickStatusUpdateExamModal;
