// Danh sách câu hỏi - phiên bản cũ/đơn giản
import React, { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import 'bootstrap/dist/css/bootstrap.min.css';

const QuestionList = ({ questions, onEdit, onDelete, onReorder }) => {
  const [searchTerm, setSearchTerm] = useState('');

  // Lọc danh sách theo từ khóa
  const filteredQuestions = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return questions;

    return questions.filter((q) => {
      const searchableText = [
        q.content,
        q.hint,
        ...(q.keywords || []),
      ].join(' ').toLowerCase();
      return searchableText.includes(term);
    });
  }, [questions, searchTerm]);

  return (
    <div className="container py-4">
      <div className="mb-4">
        <h2>Danh sách câu hỏi</h2>
        {/* Ô tìm kiếm */}
        <input
          type="text"
          className="form-control mt-3"
          placeholder="Tìm kiếm câu hỏi..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      {/* Thông báo khi rỗng */}
      {filteredQuestions.length === 0 && (
        <div className="alert alert-info">
          Không có câu hỏi nào
        </div>
      )}

      {/* Danh sách câu hỏi */}
      {filteredQuestions.map((question, index) => (
        <div key={question.id} className="card mb-3">
          <div className="card-body">
            <h5 className="card-title">{question.content}</h5>
            <p className="card-text">
              <small className="text-muted">
                Loại: {question.type === 'multiple-choice' ? 'Trắc nghiệm' : 'Tự luận'}
              </small>
            </p>
            {/* Nút hành động */}
            <div className="btn-group">
              <button
                className="btn btn-sm btn-primary"
                onClick={() => onEdit(question.id)}
              >
                Sửa
              </button>
              <button
                className="btn btn-sm btn-danger"
                onClick={() => onDelete(question.id)}
              >
                Xóa
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

QuestionList.propTypes = {
  questions: PropTypes.array.isRequired,
  onEdit: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
  onReorder: PropTypes.func,
};

export default QuestionList;