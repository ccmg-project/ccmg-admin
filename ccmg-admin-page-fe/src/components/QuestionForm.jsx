// Form nhập câu hỏi - phiên bản cũ/đơn giản
import React from 'react';
import PropTypes from 'prop-types';
import './QuestionForm.css';

const QuestionForm = ({
  draft,
  isEditing,
  onSave,
  onDraftChange,
  onCancel,
  createEmptyOption,
}) => {
  // Submit form
  const handleSubmit = (e) => {
    e.preventDefault();
    if (onSave) {
      onSave(draft);
    }
  };

  // Thay đổi nội dung câu hỏi
  const handleContentChange = (e) => {
    onDraftChange({ ...draft, content: e.target.value });
  };

  // Thay đổi loại câu hỏi
  const handleTypeChange = (type) => {
    onDraftChange({ ...draft, type });
  };

  return (
    <div className="container py-4">
      <h2>{isEditing ? 'Chỉnh sửa câu hỏi' : 'Thêm câu hỏi mới'}</h2>

      <form onSubmit={handleSubmit} className="mt-4">
        {/* Chọn loại câu hỏi */}
        <div className="mb-3">
          <label className="form-label">Loại câu hỏi</label>
          <div className="btn-group w-100">
            <button
              type="button"
              className={`btn ${draft?.type === 'multiple-choice' ? 'btn-primary' : 'btn-outline-primary'}`}
              onClick={() => handleTypeChange('multiple-choice')}
            >
              Trắc nghiệm
            </button>
            <button
              type="button"
              className={`btn ${draft?.type === 'essay' ? 'btn-primary' : 'btn-outline-primary'}`}
              onClick={() => handleTypeChange('essay')}
            >
              Tự luận
            </button>
          </div>
        </div>

        {/* Nội dung câu hỏi */}
        <div className="mb-3">
          <label className="form-label">Nội dung câu hỏi</label>
          <textarea
            className="form-control"
            rows="4"
            value={draft?.content || ''}
            onChange={handleContentChange}
            required
          />
        </div>

        {/* Đáp án cho trắc nghiệm */}
        {draft?.type === 'multiple-choice' && (
          <div className="mb-3">
            <label className="form-label">Các đáp án</label>
            {draft?.options?.map((option, index) => (
              <div key={index} className="input-group mb-2">
                <input
                  type="text"
                  className="form-control"
                  placeholder={`Đáp án ${index + 1}`}
                  value={option.text || ''}
                  onChange={(e) => {
                    const newOptions = [...draft.options];
                    newOptions[index] = { ...option, text: e.target.value };
                    onDraftChange({ ...draft, options: newOptions });
                  }}
                />
                <div className="input-group-text">
                  <input
                    type="checkbox"
                    checked={option.isCorrect || false}
                    onChange={(e) => {
                      const newOptions = draft.options.map((opt, i) => ({
                        ...opt,
                        isCorrect: i === index ? e.target.checked : false,
                      }));
                      onDraftChange({ ...draft, options: newOptions });
                    }}
                  />
                  <label className="ms-2">Đúng</label>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Gợi ý */}
        <div className="mb-3">
          <label className="form-label">Gợi ý (tùy chọn)</label>
          <textarea
            className="form-control"
            rows="2"
            value={draft?.hint || ''}
            onChange={(e) => onDraftChange({ ...draft, hint: e.target.value })}
          />
        </div>

        {/* Nút submit */}
        <div className="d-flex gap-2">
          <button type="submit" className="btn btn-primary">
            {isEditing ? 'Cập nhật' : 'Lưu câu hỏi'}
          </button>
          {onCancel && (
            <button type="button" className="btn btn-secondary" onClick={onCancel}>
              Hủy
            </button>
          )}
        </div>
      </form>
    </div>
  );
};

QuestionForm.propTypes = {
  draft: PropTypes.object,
  isEditing: PropTypes.bool,
  onSave: PropTypes.func.isRequired,
  onDraftChange: PropTypes.func.isRequired,
  onCancel: PropTypes.func,
  createEmptyOption: PropTypes.func,
};

export default QuestionForm;