// Textarea tự động giãn cao theo nội dung
import React, { useRef, useEffect } from 'react';
import PropTypes from 'prop-types';

const AutoResizeTextarea = React.forwardRef(
    ({ value, onChange, className, placeholder, rows = 3, minRows, maxRows, disabled, onFocus, onBlur, ...props }, ref) => {
        const localRef = useRef(null);

        // Tự động điều chỉnh chiều cao
        const adjustHeight = () => {
            const textarea = localRef.current;
            if (textarea) {
                textarea.style.height = 'auto';
                textarea.style.height = `${textarea.scrollHeight}px`;
            }
        };

        useEffect(() => {
            adjustHeight();
        }, [value]);

        // Xử lý cả ref bên ngoài và ref local
        const setRefs = (element) => {
            localRef.current = element;

            if (ref) {
                if (typeof ref === 'function') {
                    ref(element);
                } else {
                    ref.current = element;
                }
            }
        };

        return (
            <textarea
                ref={setRefs}
                value={value}
                onChange={(e) => {
                    adjustHeight();
                    if (onChange) onChange(e);
                }}
                className={className}
                placeholder={placeholder}
                rows={rows}
                disabled={disabled}
                onFocus={onFocus}
                onBlur={onBlur}
                style={{ resize: 'none', overflowY: 'hidden' }}
                {...props}
            />
        );
    }
);

AutoResizeTextarea.displayName = 'AutoResizeTextarea';

AutoResizeTextarea.propTypes = {
    value: PropTypes.string,
    onChange: PropTypes.func,
    className: PropTypes.string,
    placeholder: PropTypes.string,
    rows: PropTypes.number,
    disabled: PropTypes.bool,
    onFocus: PropTypes.func,
    onBlur: PropTypes.func,
};

export default AutoResizeTextarea;
