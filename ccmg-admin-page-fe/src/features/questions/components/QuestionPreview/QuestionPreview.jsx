// Component xem trước câu hỏi - hiển thị nội dung, đáp án, gợi ý, giải thích
import React from 'react';
import PropTypes from 'prop-types';
import './QuestionPreview.css';

const QuestionPreview = ({ question }) => {
    // Hiển thị placeholder khi chưa có nội dung
    if (!question || !question.content) {
        return (
            <div className="question-preview-empty">
                <p className="text-muted">Nhập nội dung câu hỏi để xem trước</p>
            </div>
        );
    }

    return (
        <div className="question-preview">
            {/* Header với badge loại câu hỏi */}
            <div className="preview-header">
                <h3>Xem trước câu hỏi</h3>
                <span className={`badge badge-${question.type}`}>
                    {question.type === 'multiple-choice' ? 'Trắc nghiệm' : 'Tự luận'}
                </span>
            </div>

            <div className="preview-content">
                {/* Nội dung câu hỏi */}
                <div className="question-text">
                    <strong>Câu hỏi:</strong>
                    <p>{question.content}</p>
                </div>

                {/* Đáp án cho trắc nghiệm */}
                {question.type === 'multiple-choice' && question.options && question.options.length > 0 && (
                    <div className="question-options">
                        <strong>Các đáp án:</strong>
                        <ul>
                            {question.options.map((option, index) => (
                                <li key={option.id || index} className={option.isCorrect ? 'correct-answer' : ''}>
                                    <span className="option-label">{String.fromCharCode(65 + index)}.</span>
                                    {option.text || <em className="text-muted">(Chưa nhập)</em>}
                                    {option.isCorrect && <span className="badge bg-success ms-2">Đáp án đúng</span>}
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                {/* Gợi ý */}
                {question.hint && (
                    <div className="question-hint">
                        <strong>💡 Gợi ý:</strong>
                        <p>{question.hint}</p>
                    </div>
                )}

                {/* Giải thích */}
                {question.explanation && (
                    <div className="question-explanation">
                        <strong>📖 Giải thích:</strong>
                        <p>{question.explanation}</p>
                    </div>
                )}

                {/* Từ khóa */}
                {question.keywords && question.keywords.length > 0 && (
                    <div className="question-keywords">
                        <strong>🏷️ Từ khóa:</strong>
                        <div className="keywords-list">
                            {question.keywords.map((keyword, index) => (
                                <span key={index} className="keyword-tag">{keyword}</span>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

QuestionPreview.propTypes = {
    question: PropTypes.object,
};

export default QuestionPreview;
