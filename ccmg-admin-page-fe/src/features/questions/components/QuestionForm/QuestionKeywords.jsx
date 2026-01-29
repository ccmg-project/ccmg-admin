// Component nhập từ khóa cho câu hỏi tự luận
import React from 'react';
import PropTypes from 'prop-types';
import { Controller } from 'react-hook-form';

const QuestionKeywords = ({ control, name, label, error }) => {
    return (
        <div className="question-keywords">
            <label className="form-label">{label}</label>
            <Controller
                name={name}
                control={control}
                render={({ field }) => (
                    <input
                        type="text"
                        className={`form-control ${error ? 'is-invalid' : ''}`}
                        placeholder="Nhập từ khóa, cách nhau bởi dấu phẩy"
                        value={Array.isArray(field.value) ? field.value.join(', ') : ''}
                        onChange={(e) => {
                            // Tách từ khóa bằng dấu phẩy
                            const keywords = e.target.value
                                .split(',')
                                .map((k) => k.trim())
                                .filter((k) => k.length > 0);
                            field.onChange(keywords);
                        }}
                    />
                )}
            />
            {error && <div className="invalid-feedback d-block">{error.message}</div>}
        </div>
    );
};

QuestionKeywords.propTypes = {
    control: PropTypes.object.isRequired,
    name: PropTypes.string.isRequired,
    label: PropTypes.string.isRequired,
    error: PropTypes.object,
};

export default QuestionKeywords;
