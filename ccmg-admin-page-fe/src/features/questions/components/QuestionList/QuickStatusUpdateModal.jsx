import React, { useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { FiCheckSquare, FiSquare, FiX } from 'react-icons/fi';
import SearchInput from '../../../../components/common/SearchInput';
import { QUESTION_STATUS_OPTIONS } from '../../constants';
import { normalizeSpaces } from '../../../../utils/stringUtils';
import './QuickTopicUpdateModal.css';

const ITEMS_PER_PAGE = 20;
const VALID_STATUS_SET = new Set(QUESTION_STATUS_OPTIONS.map((item) => item.value));

const normalizeStatusValue = (value) => {
    const normalized = String(value || '').trim();
    return VALID_STATUS_SET.has(normalized) ? normalized : null;
};

const QuickStatusUpdateModal = ({
    isOpen,
    questions,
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
    const filteredQuestions = useMemo(() => {
        const sourceList = Array.isArray(questions) ? questions : [];
        if (!normalizedSearch) return sourceList;
        return sourceList.filter((question) => {
            const content = normalizeSpaces(question?.content || '').toLowerCase();
            return content.includes(normalizedSearch);
        });
    }, [questions, normalizedSearch]);

    useEffect(() => {
        setCurrentPage(1);
    }, [normalizedSearch, isOpen]);

    const totalPages = Math.max(1, Math.ceil(filteredQuestions.length / ITEMS_PER_PAGE));
    const page = Math.min(currentPage, totalPages);
    const paginatedQuestions = filteredQuestions.slice(
        (page - 1) * ITEMS_PER_PAGE,
        page * ITEMS_PER_PAGE
    );
    const selectedCount = selectedIds.size;
    const isAllFilteredSelected = filteredQuestions.length > 0
        && filteredQuestions.every((question) => selectedIds.has(String(question?.id || '').trim()));

    const handleToggleQuestion = (questionId) => {
        const normalizedId = String(questionId || '').trim();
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
                filteredQuestions.forEach((question) => {
                    next.delete(String(question?.id || '').trim());
                });
                return next;
            }

            filteredQuestions.forEach((question) => {
                const id = String(question?.id || '').trim();
                if (id) next.add(id);
            });
            return next;
        });
    };

    const handleSubmit = async () => {
        const normalizedStatus = normalizeStatusValue(status);
        if (selectedCount === 0 || !normalizedStatus || typeof onSubmit !== 'function') return;

        await onSubmit({
            questionIds: Array.from(selectedIds),
            status: normalizedStatus,
        });
    };

    const formatStatusLabel = (value) => {
        const normalizedStatus = normalizeStatusValue(value);
        const matched = QUESTION_STATUS_OPTIONS.find((item) => item.value === normalizedStatus);
        return matched?.label || 'Active';
    };

    if (!isOpen) return null;

    return (
        <div className="quick-topic-modal__overlay" onClick={onClose}>
            <div className="quick-topic-modal__container" onClick={(event) => event.stopPropagation()}>
                <div className="quick-topic-modal__header">
                    <div>
                        <h3>Cập nhật nhanh trạng thái</h3>
                        <p>
                            Chọn các câu hỏi trắc nghiệm cần cập nhật và gán lại trạng thái đồng loạt.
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
                        placeholder="Tìm kiếm nội dung câu hỏi..."
                    />
                    <select
                        className="form-select quick-topic-modal__topic-select"
                        value={status}
                        onChange={(event) => setStatus(event.target.value)}
                        disabled={isSubmitting}
                    >
                        {QUESTION_STATUS_OPTIONS.map((item) => (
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
                        disabled={filteredQuestions.length === 0 || isSubmitting}
                    >
                        {isAllFilteredSelected ? <FiCheckSquare /> : <FiSquare />}
                        {isAllFilteredSelected
                            ? `Bỏ chọn tất cả kết quả (${filteredQuestions.length})`
                            : `Chọn tất cả kết quả (${filteredQuestions.length})`}
                    </button>
                    <span>
                        Đã chọn: <strong>{selectedCount}</strong>
                    </span>
                </div>

                <div className="quick-topic-modal__list">
                    {paginatedQuestions.length === 0 && (
                        <div className="quick-topic-modal__empty">
                            Không có câu hỏi trắc nghiệm phù hợp với điều kiện tìm kiếm.
                        </div>
                    )}

                    {paginatedQuestions.map((question) => {
                        const normalizedId = String(question?.id || '').trim();
                        const isSelected = selectedIds.has(normalizedId);
                        return (
                            <button
                                key={normalizedId}
                                type="button"
                                className={`quick-topic-modal__item ${isSelected ? 'is-selected' : ''}`}
                                onClick={() => handleToggleQuestion(normalizedId)}
                                disabled={isSubmitting}
                            >
                                <span className="quick-topic-modal__item-check">
                                    {isSelected ? <FiCheckSquare /> : <FiSquare />}
                                </span>
                                <span className="quick-topic-modal__item-content">
                                    <span className="quick-topic-modal__item-text">{question?.content || ''}</span>
                                    <span className="quick-topic-modal__item-meta">
                                        ID: {normalizedId} · {formatStatusLabel(question?.status)}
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

QuickStatusUpdateModal.propTypes = {
    isOpen: PropTypes.bool,
    questions: PropTypes.arrayOf(PropTypes.shape({
        id: PropTypes.string,
        content: PropTypes.string,
        status: PropTypes.string,
    })),
    isSubmitting: PropTypes.bool,
    onClose: PropTypes.func.isRequired,
    onSubmit: PropTypes.func.isRequired,
};

QuickStatusUpdateModal.defaultProps = {
    isOpen: false,
    questions: [],
    isSubmitting: false,
};

export default QuickStatusUpdateModal;
