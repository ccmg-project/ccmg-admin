// Component hiển thị 1 câu hỏi trong danh sách
import React from 'react';
import PropTypes from 'prop-types';
import { FiEye, FiEdit2, FiTrash2 } from 'react-icons/fi';
import './QuestionListItem.css';

const QuestionListItem = ({ question, index, onEdit, onDelete, onPreview, isBusy }) => {
    // Format ngày giờ
    const formatDate = (date) => {
        if (!date) return null;
        try {
            let d;
            if (date && typeof date === 'object' && date.seconds) {
                d = new Date(date.seconds * 1000);
            } else if (date instanceof Date) {
                d = date;
            } else {
                d = new Date(date);
            }

            if (!Number.isNaN(d.getTime())) {
                const hours = d.getHours().toString().padStart(2, '0');
                const minutes = d.getMinutes().toString().padStart(2, '0');
                const day = d.getDate().toString().padStart(2, '0');
                const month = (d.getMonth() + 1).toString().padStart(2, '0');
                const year = d.getFullYear();
                return `${hours}:${minutes} ${day}/${month}/${year}`;
            }

            return null;
        } catch {
            return null;
        }
    };

    // Label cho lĩnh vực
    const getCategoryLabel = (category) => {
        if (category === 'CO_SO') return 'Cơ sở';
        if (category === 'CHUYEN_MON') return 'Chuyên môn';
        return category || '';
    };

    // Label cho loại câu hỏi
    const getTypeLabel = (type) => {
        if (type === 'multiple-choice') return 'Trắc nghiệm';
        if (type === 'essay') return 'Tự luận';
        return type;
    };

    // Lấy danh sách đáp án từ nhiều định dạng khác nhau
    const getOptionsFromData = (q) => {
        if (Array.isArray(q.options) && q.options.length > 0) {
            return q.options.map((opt, idx) => ({
                id: opt.id || idx,
                text: opt.text || opt.label || opt,
                label: String.fromCharCode(65 + idx),
                isCorrect: Boolean(opt.isCorrect),
            }));
        }

        if (Array.isArray(q.answers) && q.answers.length > 0) {
            return q.answers.map((ans, idx) => ({
                id: idx,
                text: typeof ans === 'string' ? ans : (ans.text || ans.label || ''),
                label: String.fromCharCode(65 + idx),
                isCorrect: Boolean(ans.isCorrect),
            }));
        }

        // Format object { A: '...', B: '...' }
        if (q.answers && typeof q.answers === 'object' && !Array.isArray(q.answers)) {
            const keys = ['A', 'B', 'C', 'D', 'E', 'F'];
            let correctKey = null;

            if (q.correctIndex !== undefined) {
                const idxStr = String(q.correctIndex);
                if (['0', '1', '2', '3', '4', '5'].includes(idxStr)) {
                    correctKey = keys[parseInt(idxStr, 10)];
                } else {
                    correctKey = idxStr;
                }
            }

            return keys.map((key) => {
                const val = q.answers[key];
                if (!val) return null;

                return {
                    id: key,
                    text: val,
                    label: key,
                    isCorrect: key === correctKey,
                };
            }).filter(Boolean);
        }

        return [];
    };

    const options = getOptionsFromData(question);
    const visibleOptions = options;
    const explanationText = typeof question.explanation === 'string' ? question.explanation.trim() : '';
    const lastEditedName = question.lastEditedBy?.displayName || question.lastEditedBy?.username || '';
    const topicNumber = question.topicNumber ? `Chuyên đề ${question.topicNumber}` : '';

    return (
        <div className="question-list-item">
            {/* Header - số thứ tự, badge, nút hành động */}
            <div className="question-item-header">
                <div className="question-header-left">
                    {typeof index === 'number' && (
                        <span className="question-number">#{index + 1}</span>
                    )}
                    <div className="question-badges">
                        <span className={`badge badge-type ${question.type}`}>
                            {getTypeLabel(question.type)}
                        </span>
                        {question.category && (
                            <span className="badge badge-group">
                                {getCategoryLabel(question.category)}
                            </span>
                        )}
                        {topicNumber && (
                            <span className="badge badge-topic">
                                {topicNumber}
                            </span>
                        )}
                        {question.isVerified && (
                            <span className="badge badge-verified text-success border-success" title="Đã kiểm duyệt">
                                ✓ Đã duyệt
                            </span>
                        )}
                        {question.isLawUpdating && (
                            <span className="badge badge-law-updating text-warning border-warning" title="Luật sắp thay đổi">
                                ⚠ Sắp cập nhật
                            </span>
                        )}
                        {question.isPriority && (
                            <span className="badge text-primary border-primary" title="Câu hỏi ưu tiên">
                                ★ Ưu tiên
                            </span>
                        )}
                    </div>
                </div>

                {/* Nút hành động */}
                <div className="question-item-actions">
                    {onPreview && (
                        <button
                            type="button"
                            className="btn-icon btn-view"
                            onClick={() => onPreview(question)}
                            disabled={isBusy}
                            title="Xem chi tiết"
                        >
                            <FiEye size={18} />
                        </button>
                    )}
                    <button
                        type="button"
                        className="btn-icon btn-edit"
                        onClick={() => onEdit(question)}
                        disabled={isBusy}
                        title="Chỉnh sửa"
                    >
                        <FiEdit2 size={18} />
                    </button>
                    <button
                        type="button"
                        className="btn-icon btn-delete"
                        onClick={() => onDelete(question.id)}
                        disabled={isBusy}
                        title="Xóa"
                    >
                        <FiTrash2 size={18} />
                    </button>
                </div>
            </div>

            {/* Nội dung câu hỏi */}
            <div className="question-item-content">
                <p className="question-text">{question.content}</p>
                {question.type === 'essay' && Array.isArray(question.keywords) && question.keywords.length > 0 && (
                    <div className="question-keywords">
                        {question.keywords.slice(0, 5).map((kw, idx) => (
                            <span key={idx} className="badge-keyword">{kw}</span>
                        ))}
                        {question.keywords.length > 5 && (
                            <span className="badge-keyword">+{question.keywords.length - 5}</span>
                        )}
                    </div>
                )}
            </div>

            {/* Thống kê sử dụng */}
            <div className="question-usage-stats">
                {Array.isArray(question.usedInExams) && question.usedInExams.length > 0 ? (
                    <div
                        className="usage-badge active"
                        title={`Sử dụng trong: ${question.usedInExams.join(', ')}`}
                    >
                        <span className="usage-icon">i</span>
                        <span className="usage-text">
                            Đã xuất hiện trong <strong>{question.usedInExams.length}</strong> bộ đề
                        </span>
                    </div>
                ) : (
                    <div className="usage-badge inactive">
                        <span className="usage-icon">i</span>
                        <span className="usage-text">Chưa được sử dụng trong bộ đề nào</span>
                    </div>
                )}
            </div>

            {/* Thời gian tạo/cập nhật */}
            {(formatDate(question.createdAt) || formatDate(question.updatedAt)) && (
                <div className="question-item-meta">
                    {formatDate(question.createdAt) && (
                        <span className="meta-item">Tạo: {formatDate(question.createdAt)}</span>
                    )}
                    {formatDate(question.updatedAt) && (
                        <span className="meta-item">Cập nhật: {formatDate(question.updatedAt)}</span>
                    )}
                    {lastEditedName && (
                        <span className="meta-item">Cập nhật bởi: {lastEditedName}</span>
                    )}
                </div>
            )}

            {/* Preview đáp án cho trắc nghiệm */}
            {question.type === 'multiple-choice' && options.length > 0 && (
                <div className="question-options-preview">
                    {visibleOptions.map((opt) => (
                        <div
                            key={opt.id}
                            className={`option-preview-item ${opt.isCorrect ? 'correct' : ''}`}
                        >
                            <span className="option-icon">{opt.label}</span>
                            <span className="option-text">{opt.text}</span>
                            {opt.isCorrect && <span className="option-check">✓</span>}
                        </div>
                    ))}
                </div>
            )}

            {explanationText && (
                <div className="question-explanation-preview">
                    <p className="question-explanation-title">Giải thích</p>
                    <p className="question-explanation-text">{explanationText}</p>
                </div>
            )}
        </div>
    );
};

QuestionListItem.propTypes = {
    question: PropTypes.object.isRequired,
    index: PropTypes.number,
    onEdit: PropTypes.func.isRequired,
    onDelete: PropTypes.func.isRequired,
    onPreview: PropTypes.func,
    isBusy: PropTypes.bool,
};

export default QuestionListItem;
