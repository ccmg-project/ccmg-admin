// Toggle chọn loại câu hỏi: Trắc nghiệm / Tự luận
import React from 'react';
import PropTypes from 'prop-types';

const QuestionTypeToggle = ({ value, onChange, disabled }) => {
    return (
        <div className="question-type-toggle">
            <button
                type="button"
                className={`toggle-btn ${value === 'multiple-choice' ? 'active' : ''}`}
                onClick={() => onChange('multiple-choice')}
                disabled={disabled}
            >
                Trắc nghiệm
            </button>
            <button
                type="button"
                className={`toggle-btn ${value === 'essay' ? 'active' : ''}`}
                onClick={() => onChange('essay')}
                disabled={disabled}
            >
                Tự luận
            </button>
        </div>
    );
};

QuestionTypeToggle.propTypes = {
    value: PropTypes.string.isRequired,
    onChange: PropTypes.func.isRequired,
    disabled: PropTypes.bool,
};

export default QuestionTypeToggle;
