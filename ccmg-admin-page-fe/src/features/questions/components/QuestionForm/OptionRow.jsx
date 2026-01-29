// Component 1 dòng đáp án - dùng cho form cũ
import React from 'react';
import PropTypes from 'prop-types';
import { Controller } from 'react-hook-form';
import AutoResizeTextarea from '../../../../components/common/AutoResizeTextarea';

const OptionRow = ({
    index,
    control,
    field,
    isCorrect,
    errors,
    isSaving,
    onRemove,
    onMarkCorrect,
}) => {
    return (
        <div className="option-row d-flex align-items-start gap-2 mb-3">
            {/* Radio chọn đáp án đúng */}
            <div className="option-radio mt-2">
                <input
                    type="radio"
                    name="correctOption"
                    checked={isCorrect}
                    onChange={() => onMarkCorrect(index)}
                    disabled={isSaving}
                    className="form-check-input"
                />
            </div>

            {/* Input nội dung đáp án */}
            <div className="option-input flex-grow-1">
                <Controller
                    name={`options.${index}.text`}
                    control={control}
                    rules={{ required: 'Vui lòng nhập nội dung đáp án' }}
                    render={({ field: inputField }) => (
                        <AutoResizeTextarea
                            {...inputField}
                            className={`form-control ${errors.options?.[index]?.text ? 'is-invalid' : ''}`}
                            placeholder={`Đáp án ${String.fromCharCode(65 + index)}`}
                            disabled={isSaving}
                        />
                    )}
                />
                {errors.options?.[index]?.text && (
                    <div className="invalid-feedback d-block">
                        {errors.options[index].text.message}
                    </div>
                )}
            </div>

            {/* Nút xóa đáp án */}
            <button
                type="button"
                className="btn btn-sm btn-outline-danger mt-1"
                onClick={() => onRemove(index)}
                disabled={isSaving}
            >
                ✕
            </button>
        </div>
    );
};

OptionRow.propTypes = {
    index: PropTypes.number.isRequired,
    control: PropTypes.object.isRequired,
    field: PropTypes.object.isRequired,
    isCorrect: PropTypes.bool,
    errors: PropTypes.object,
    isSaving: PropTypes.bool,
    onRemove: PropTypes.func.isRequired,
    onMarkCorrect: PropTypes.func.isRequired,
};

export default OptionRow;
