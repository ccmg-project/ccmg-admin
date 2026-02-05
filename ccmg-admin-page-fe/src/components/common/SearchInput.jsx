import React from 'react';
import { FiSearch, FiX } from 'react-icons/fi';
import './SearchInput.css';

const SearchInput = ({
    value,
    onChange,
    placeholder = "Tìm kiếm...",
    className = "",
    autoFocus = false
}) => {
    const handleClear = () => {
        const event = {
            target: { value: '' }
        };
        onChange(event);
    };

    // Use "global-search-box" as the base class to inherit global styles
    // Allow className prop to override or append (e.g., width adjustments)
    const containerClass = `global-search-box ${className}`;

    return (
        <div className={containerClass}>
            <FiSearch className="search-icon" />
            <input
                type="text"
                value={value}
                onChange={onChange}
                placeholder={placeholder}
                autoFocus={autoFocus}
            />
            {value && (
                <button type="button" className="clear-btn" onClick={handleClear}>
                    <FiX />
                </button>
            )}
        </div>
    );
};

export default SearchInput;
