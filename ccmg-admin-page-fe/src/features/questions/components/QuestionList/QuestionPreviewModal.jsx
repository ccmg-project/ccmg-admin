// Modal xem trước chi tiết câu hỏi
import React from 'react';
import PropTypes from 'prop-types';
import { FiX } from 'react-icons/fi';
import AnnotatedText, { ANNOTATION_FIELD } from './AnnotatedText';
import './QuestionPreviewModal.css';

const QuestionPreviewModal = ({ question, onClose }) => {
    if (!question) return null;

    // Lấy danh sách đáp án từ nhiều định dạng
    const getOptionsFromData = (q) => {
        if (Array.isArray(q.options) && q.options.length > 0) {
            return q.options.map((opt, idx) => ({
                ...opt,
                optionIndex: idx,
            }));
        }
        if (Array.isArray(q.answers) && q.answers.length > 0) {
            return q.answers.map((ans, idx) => ({
                ...(typeof ans === 'string' ? { text: ans } : ans),
                optionIndex: idx,
            }));
        }

        if (q.answers && typeof q.answers === 'object') {
            const keys = ['A', 'B', 'C', 'D', 'E', 'F'];
            let correctKey = null;
            if (q.correctIndex !== undefined) {
                const idxStr = String(q.correctIndex);
                if (['0', '1', '2', '3'].includes(idxStr)) correctKey = keys[parseInt(idxStr, 10)];
                else correctKey = idxStr;
            }

            return keys.map((key, idx) => {
                const val = q.answers[key];
                if (!val) return null;
                return {
                    id: key,
                    text: val,
                    label: key,
                    isCorrect: key === correctKey,
                    optionIndex: idx,
                };
            }).filter(Boolean);
        }
        return [];
    };

    const options = getOptionsFromData(question);
    const topicNumber = question.topicNumber ? `Chuyên đề ${question.topicNumber}` : '---';

    return (
        <div className="question-preview-modal__backdrop" onClick={onClose}>
            <div className="question-preview-modal__content" onClick={(e) => e.stopPropagation()}>
                {/* Header */}
                <div className="question-preview-modal__header">
                    <h3>Xem trước câu hỏi</h3>
                    <button className="question-preview-modal__close-btn" onClick={onClose} title="Đóng">
                        <FiX />
                    </button>
                </div>

                <div className="question-preview-modal__body">
                    {/* Nội dung câu hỏi */}
                    <div className="question-preview-section">
                        <label>CÂU HỎI:</label>
                        <div className="question-text-box">
                            <AnnotatedText
                                text={question.content}
                                annotations={question.annotations}
                                field={ANNOTATION_FIELD.CONTENT}
                            />
                        </div>
                    </div>

                    {/* Thông tin chung */}
                    <div className="question-preview-section">
                        <label>THÔNG TIN CHUNG:</label>
                        <div className="meta-info-grid">
                            <div className="meta-row">
                                <span className="meta-label">Lĩnh vực:</span>
                                <span className="meta-value fw-bold text-primary">{question.category || '---'}</span>
                            </div>
                            <div className="meta-row">
                                <span className="meta-label">Chuyên đề:</span>
                                <span className="meta-value fw-bold text-primary">{topicNumber}</span>
                            </div>
                        </div>
                    </div>

                    {/* Thông tin tự luận */}
                    {question.type === 'essay' && (
                        <div className="question-preview-section">
                            <label>THÔNG TIN CHI TIẾT:</label>
                            <div className="meta-info-grid">
                                <div className="meta-row">
                                    <span className="meta-label">Từ khóa:</span>
                                    <div className="meta-value d-flex flex-wrap gap-1">
                                        {Array.isArray(question.keywords) && question.keywords.length > 0 ? (
                                            question.keywords.map((k, i) => (
                                                <span key={i} className="badge bg-secondary opacity-75">{k}</span>
                                            ))
                                        ) : (
                                            <span className="text-muted fst-italic">Không có từ khóa</span>
                                        )}
                                    </div>
                                </div>
                                <div className="meta-row">
                                    <span className="meta-label">Trạng thái:</span>
                                    <span className={`meta-value fw-bold ${question.isVerified ? 'text-success' : 'text-muted'}`}>
                                        {question.isVerified ? '✓ Đã kiểm duyệt' : 'Draft / Chưa duyệt'}
                                    </span>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Đáp án trắc nghiệm */}
                    {question.type === 'multiple-choice' && options.length > 0 && (
                        <div className="question-preview-section">
                            <label>CÁC ĐÁP ÁN:</label>
                            <div className="preview-options-list">
                                {options.map((opt, index) => (
                                    <div key={index} className={`preview-option-item ${opt.isCorrect ? 'correct' : ''}`}>
                                        <span className="option-badge">{opt.label || String.fromCharCode(65 + index)}</span>
                                        <span className="option-content">
                                            <AnnotatedText
                                                text={opt.text}
                                                annotations={question.annotations}
                                                field={ANNOTATION_FIELD.OPTION}
                                                optionIndex={opt.optionIndex}
                                            />
                                        </span>
                                        {opt.isCorrect && <span className="option-check-icon">✓</span>}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Giải thích */}
                    {question.explanation && (
                        <div className="question-preview-section">
                            <label>GIẢI THÍCH:</label>
                            <div className="explanation-box">
                                <AnnotatedText
                                    text={question.explanation}
                                    annotations={question.annotations}
                                    field={ANNOTATION_FIELD.EXPLANATION}
                                />
                            </div>
                        </div>
                    )}
                </div>

            </div>
        </div>
    );
};

QuestionPreviewModal.propTypes = {
    question: PropTypes.object,
    onClose: PropTypes.func.isRequired,
};

export default QuestionPreviewModal;
