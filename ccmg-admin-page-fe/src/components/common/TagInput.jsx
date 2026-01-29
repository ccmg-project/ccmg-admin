// Component nhập tag - nhấn Enter hoặc dấu phẩy để thêm
import React, { useState } from 'react';
import PropTypes from 'prop-types';
import { FiX } from 'react-icons/fi';
import './TagInput.css';

const TagInput = ({ value = [], onChange, placeholder, className, isInvalid }) => {
    const [inputValue, setInputValue] = useState('');

    const handleKeyDown = (e) => {
        // Thêm tag khi nhấn Enter hoặc dấu phẩy
        if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            const trimmed = inputValue.trim();
            if (trimmed && !value.includes(trimmed)) {
                onChange([...value, trimmed]);
                setInputValue('');
            }
        }
        // Xóa tag cuối khi nhấn Backspace và input rỗng
        else if (e.key === 'Backspace' && !inputValue && value.length > 0) {
            onChange(value.slice(0, -1));
        }
    };

    const removeTag = (tagToRemove) => {
        onChange(value.filter(tag => tag !== tagToRemove));
    };

    return (
        <div className={`tag-input-container ${className || ''}`}>
            <div className={`tag-list ${isInvalid ? 'is-invalid' : ''}`}>
                {value.map((tag, index) => (
                    <div key={index} className="tag-chip">
                        <span>{tag}</span>
                        <button type="button" onClick={() => removeTag(tag)} className="tag-remove-btn">
                            <FiX />
                        </button>
                    </div>
                ))}
                <input
                    type="text"
                    className="tag-input-field"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={value.length === 0 ? placeholder : ''}
                />
            </div>
        </div>
    );
};

TagInput.propTypes = {
    value: PropTypes.arrayOf(PropTypes.string),
    onChange: PropTypes.func.isRequired,
    placeholder: PropTypes.string,
    className: PropTypes.string,
};

export default TagInput;
