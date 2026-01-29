// Xem trước câu hỏi - phiên bản cũ/đơn giản
import React from 'react';
import PropTypes from 'prop-types';

const QuestionPreview = ({ question }) => {
  // Placeholder khi chưa chọn câu hỏi
  if (!question || !question.content) {
    return (
      <div className="container py-4">
        <p className="text-muted">Chọn câu hỏi để xem trước</p>
      </div>
    );
  }

  return (
    <div className="container py-4">
      <h2>Xem trước câu hỏi</h2>

      <div className="card mt-3">
        <div className="card-body">
          {/* Nội dung câu hỏi */}
          <h5 className="card-title">Câu hỏi:</h5>
          <p>{question.content}</p>

          {/* Đáp án cho trắc nghiệm */}
          {question.type === 'multiple-choice' && question.options && (
            <div className="mt-3">
              <h6>Các đáp án:</h6>
              <ul className="list-group">
                {question.options.map((option, index) => (
                  <li
                    key={index}
                    className={`list-group-item ${option.isCorrect ? 'list-group-item-success' : ''}`}
                  >
                    {option.text}
                    {option.isCorrect && <span className="badge bg-success ms-2">Đúng</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Gợi ý */}
          {question.hint && (
            <div className="mt-3">
              <h6>Gợi ý:</h6>
              <p className="text-muted">{question.hint}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

QuestionPreview.propTypes = {
  question: PropTypes.object,
};

export default QuestionPreview;