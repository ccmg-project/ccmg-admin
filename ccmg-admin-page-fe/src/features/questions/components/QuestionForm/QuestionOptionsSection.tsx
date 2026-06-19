import React from 'react';
import { Card, Button, Typography, Space } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { UseFieldArrayAppend, UseFieldArrayRemove, useFormContext } from 'react-hook-form';
import DraggableOption from './DraggableOption';
import { useQuestionFormContext } from './QuestionFormContext';
import { createEmptyQuestionOption } from '../../utils/questionOptionUtils';

const { Text } = Typography;

interface QuestionOptionsSectionProps {
  fields: any[];
  append: UseFieldArrayAppend<any, 'options'>;
  remove: UseFieldArrayRemove;
}

const QuestionOptionsSection: React.FC<QuestionOptionsSectionProps> = ({ fields, append, remove }) => {
  const { control, formState: { errors }, watch, setValue, clearErrors } = useFormContext();
  const { 
    optionAnnotatedTerms,
    dictionaryPanelState,
    handleAnnotationTermClick
  } = useQuestionFormContext();

  const watchedOptions = watch('options') || [];
  const rootError = errors?.root?.correctOption as { message?: string } | undefined;

  // Xử lý kéo thả đổi chỗ đáp án
  const moveOption = React.useCallback(
    (dragIndex: number, hoverIndex: number) => {
      const draggedOption = watchedOptions[dragIndex];
      const newOptions = [...watchedOptions];
      newOptions.splice(dragIndex, 1);
      newOptions.splice(hoverIndex, 0, draggedOption);
      setValue('options', newOptions, { shouldValidate: true, shouldDirty: true });
    },
    [watchedOptions, setValue]
  );

  // Đánh dấu đáp án đúng
  const handleMarkCorrect = React.useCallback(
    (index: number) => {
      const updatedOptions = watchedOptions.map((opt: any, i: number) => ({
        ...opt,
        isCorrect: i === index,
      }));
      setValue('options', updatedOptions, { shouldValidate: true, shouldDirty: true });
      if (rootError) {
        clearErrors('root.correctOption');
      }
    },
    [watchedOptions, setValue, rootError, clearErrors]
  );

  const getOptionLabel = (index: number) => String.fromCharCode(65 + index);

  return (
    <Card 
      id="options-section"
      title="Danh sách đáp án" 
      extra={
        <Button 
          type="dashed" 
          icon={<PlusOutlined />} 
          onClick={() => append(createEmptyQuestionOption())}
        >
          Thêm đáp án
        </Button>
      }
      styles={{ body: { padding: '16px' } }}
    >
      {rootError?.message && (
        <div style={{ marginBottom: 16 }}>
          <Text type="danger" strong>{rootError.message}</Text>
        </div>
      )}
      
      <div className="options-container-modern">
        {fields.map((field, index) => (
          <DraggableOption
            key={field.id}
            field={field}
            index={index}
            moveOption={moveOption}
            control={control}
            errors={errors}
            watchedOptions={watchedOptions}
            handleMarkCorrect={handleMarkCorrect}
            getOptionLabel={getOptionLabel}
            onRemove={remove}
            canRemove={fields.length > 2} // Minimum 2 options required
            annotations={optionAnnotatedTerms[String(index)] || []}
            dictionaryDefinitions={{}} // Dictionary map placeholder
            onTextSelection={(e, idx) => {
              // TODO: Wire up text selection to context for annotation mapping
              console.log('Selected option text', idx);
            }}
            onAnnotationClick={(payload, idx) => {
              if (typeof handleAnnotationTermClick === 'function') {
                handleAnnotationTermClick(payload, 'OPTION', idx);
              }
            }}
            onLiveTextChange={(idx, val) => {
              // TODO: Live text change handling for TTS updates
            }}
          />
        ))}
      </div>
    </Card>
  );
};

export default QuestionOptionsSection;
