// Component đáp án có thể kéo thả - dùng react-dnd
import React, { useRef } from 'react';
import { useDrag, useDrop } from 'react-dnd';
import { FiGrid, FiTrash2 } from 'react-icons/fi';
import { Controller } from 'react-hook-form';
import AnnotatedContentEditor from './AnnotatedContentEditor';

const DraggableOption = ({
    field,
    index,
    moveOption,
    control,
    errors,
    watchedOptions,
    handleMarkCorrect,
    getOptionLabel,
    onRemove,
    canRemove,
    onTextSelection,
    annotations,
    dictionaryDefinitions,
    onAnnotationClick,
    onLiveTextChange,
}) => {
    const ref = useRef(null);

    // Logic thả - xác định vị trí thả
    const [{ handlerId }, drop] = useDrop({
        accept: 'OPTION_ROW',
        collect(monitor) {
            return {
                handlerId: monitor.getHandlerId(),
            };
        },
        hover(item, monitor) {
            if (!ref.current) return;

            const dragIndex = item.index;
            const hoverIndex = index;

            if (dragIndex === hoverIndex) return;

            const hoverBoundingRect = ref.current?.getBoundingClientRect();
            const hoverMiddleY = (hoverBoundingRect.bottom - hoverBoundingRect.top) / 2;
            const clientOffset = monitor.getClientOffset();
            const hoverClientY = clientOffset.y - hoverBoundingRect.top;

            // Chỉ di chuyển khi vượt quá nửa chiều cao
            if (dragIndex < hoverIndex && hoverClientY < hoverMiddleY) return;
            if (dragIndex > hoverIndex && hoverClientY > hoverMiddleY) return;

            moveOption(dragIndex, hoverIndex);
            item.index = hoverIndex;
        },
    });

    // Logic kéo
    const [{ isDragging }, drag] = useDrag({
        type: 'OPTION_ROW',
        item: () => {
            return { id: field.fieldKey || field.id, index };
        },
        collect: (monitor) => ({
            isDragging: monitor.isDragging(),
        }),
    });

    const opacity = isDragging ? 0.3 : 1;
    drag(drop(ref));

    const optionError = errors.options?.[index]?.text;
    const isCorrect = watchedOptions[index]?.isCorrect;

    return (
        <div
            ref={ref}
            style={{ opacity }}
            className={`option-row-modern draggable-item ${isCorrect ? 'correct' : ''} ${optionError ? 'border-danger' : ''}`}
            onClick={() => handleMarkCorrect(index)}
            data-handler-id={handlerId}
        >
            {/* Tay cầm kéo */}
            <div className="drag-handle" title="Kéo để sắp xếp">
                <FiGrid />
            </div>

            {/* Label A, B, C, D */}
            <div className="option-label-modern">{getOptionLabel(index)}</div>

            {/* Input nội dung đáp án */}
            <div className="option-input-wrap">
                <Controller
                    name={`options.${index}.text`}
                    control={control}
                    rules={{ required: `Vui lòng nhập nội dung đáp án ${getOptionLabel(index)}` }}
                    render={({ field: inputField }) => (
                        <AnnotatedContentEditor
                            value={inputField.value || ''}
                            annotations={annotations}
                            dictionaryDefinitions={dictionaryDefinitions}
                            className={`modern-text-input option-annotation-editor annotation-content-editable ${optionError ? 'is-invalid' : ''}`.trim()}
                            // Truyền index để editor tự gắn data-attribute phục vụ đồng bộ chính xác theo từng đáp án.
                            dataOptionIndex={index}
                            placeholder={`Nhập nội dung đáp án ${getOptionLabel(index)}...`}
                            isInvalid={Boolean(optionError)}
                            onChange={inputField.onChange}
                            onLiveTextChange={(nextValue) => {
                                if (typeof onLiveTextChange === 'function') {
                                    onLiveTextChange(index, nextValue);
                                }
                            }}
                            onClick={(e) => e.stopPropagation()}
                            onSelect={(event) => {
                                event.stopPropagation();
                                if (typeof onTextSelection === 'function') {
                                    onTextSelection(event, index);
                                }
                            }}
                            onAnnotationClick={(payload) => {
                                if (typeof onAnnotationClick === 'function') {
                                    onAnnotationClick(payload, index);
                                }
                            }}
                        />
                    )}
                />
                {optionError && (
                    <div className="error-text small mt-1">
                        {optionError.message}
                    </div>
                )}
            </div>

            {/* Nút xóa */}
            {canRemove && (
                <button
                    type="button"
                    className="remove-option-btn"
                    onClick={(e) => {
                        e.stopPropagation();
                        onRemove(index);
                    }}
                    title="Xóa đáp án này"
                >
                    <FiTrash2 />
                </button>
            )}

            {/* Indicator đáp án đúng */}
            <div className="option-select-indicate">
                <div className={`radio-circle ${isCorrect ? 'checked' : ''}`}>
                    {isCorrect && <div className="radio-dot" />}
                </div>
            </div>
        </div>
    );
};

export default DraggableOption;
