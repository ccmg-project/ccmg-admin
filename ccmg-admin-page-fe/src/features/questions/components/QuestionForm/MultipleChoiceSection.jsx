// Section đáp án cho câu hỏi trắc nghiệm
import React from 'react';
import PropTypes from 'prop-types';
import { Controller } from 'react-hook-form';
import AutoResizeTextarea from '../../../../components/common/AutoResizeTextarea';

const MultipleChoiceSection = ({
    control,
    fields,
    watchedOptions,
    errors,
    isSaving,
    onAddOption,
    onRemoveOption,
    onMarkCorrect,
}) => {
    // Tạo label A, B, C, D
    const getOptionLabel = (index) => {
        return String.fromCharCode(65 + index);
    };

    return (
        <div className="multiple-choice-section">
            <div className="question-options-wrapper">
                {fields.map((field, index) => {
                    const isCorrect = watchedOptions[index]?.isCorrect;

                    return (
                        <div
                            key={field.id}
                            className={`option-item ${isCorrect ? 'is-correct' : ''}`}
                            onClick={() => onMarkCorrect(index)}
                        >
                            {/* Label đáp án */}
                            <span className="option-label">
                                {getOptionLabel(index)}
                            </span>

                            {/* Input nội dung */}
                            <div className="option-input-wrapper">
                                <Controller
                                    name={`options.${index}.text`}
                                    control={control}
                                    rules={{ required: `Vui lòng nhập đáp án ${getOptionLabel(index)}` }}
                                    render={({ field }) => (
                                        <AutoResizeTextarea
                                            {...field}
                                            className="option-input"
                                            placeholder={`Nhập nội dung đáp án ${getOptionLabel(index)}...`}
                                            disabled={isSaving}
                                            rows={1}
                                            onClick={(e) => e.stopPropagation()}
                                        />
                                    )}
                                />
                            </div>

                            {/* Radio chọn đáp án đúng */}
                            <input
                                type="radio"
                                name="correctOption"
                                checked={isCorrect || false}
                                onChange={() => onMarkCorrect(index)}
                                disabled={isSaving}
                                className="correct-radio"
                                title="Đánh dấu là đáp án đúng"
                                onClick={(e) => e.stopPropagation()}
                            />
                        </div>
                    );
                })}
            </div>

            {/* Thông báo lỗi */}
            {errors.options && (
                <div className="form-error-message text-center">
                    {typeof errors.options.message === 'string'
                        ? errors.options.message
                        : "Vui lòng nhập đầy đủ các đáp án"}
                </div>
            )}
        </div>
    );
};

MultipleChoiceSection.propTypes = {
    control: PropTypes.object.isRequired,
    fields: PropTypes.array.isRequired,
    watchedOptions: PropTypes.array.isRequired,
    errors: PropTypes.object,
    isSaving: PropTypes.bool,
    onAddOption: PropTypes.func.isRequired,
    onRemoveOption: PropTypes.func.isRequired,
    onMarkCorrect: PropTypes.func.isRequired,
};

export default MultipleChoiceSection;
