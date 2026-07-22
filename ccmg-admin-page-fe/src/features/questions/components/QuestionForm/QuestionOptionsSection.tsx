import React from 'react';
import { Card, Button, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { useFieldArray, useFormContext } from 'react-hook-form';
import DraggableOption from './DraggableOption';
import { useQuestionFormContext } from './QuestionFormContext';
import { createEmptyQuestionOption } from '../../utils/questionOptionUtils';
import { SUPPORTED_LANGUAGES } from '../../constants';
import type { QuestionFormValues } from '../../hooks/useQuestionForm';
import type { QuestionOption, QuestionRecord } from '../../types';

const { Text } = Typography;

const QuestionOptionsSection: React.FC<{ langCode: string }> = ({ langCode }) => {
  const { control, formState: { errors }, watch, setValue, getValues, clearErrors } = useFormContext<QuestionFormValues>();
  const { 
    handleAnnotationTermClick,
    draft,
    dictionaryDefinitionMap,
  } = useQuestionFormContext();

  const langAnnotations = (draft?.translations?.[langCode]?.annotations || []) as QuestionRecord[];
  const optionAnnotatedTerms: Record<string, QuestionRecord[]> = {};
  langAnnotations.filter((annotation) => String(annotation.field).toLowerCase() === 'option').forEach((annotation) => {
    const optionIndex = String(annotation.optionIndex ?? '');
    if (!optionAnnotatedTerms[optionIndex]) optionAnnotatedTerms[optionIndex] = [];
    optionAnnotatedTerms[optionIndex].push(annotation);
  });

  const optionsFieldName = `translations.${langCode}.answers`;
  const { fields, append, remove } = useFieldArray({
    control,
    name: optionsFieldName as 'translations.vi.answers',
  });

  const watchedOptions = watch(optionsFieldName) || [];
  const rootError = errors?.root?.correctOption as { message?: string } | undefined;

  // Xử lý kéo thả đổi chỗ đáp án (đồng bộ các ngôn ngữ)
  const moveOption = React.useCallback(
    (dragIndex: number, hoverIndex: number) => {
      SUPPORTED_LANGUAGES.forEach(lang => {
        const path = `translations.${lang.code}.answers`;
        const currentLangOptions = (getValues(path as 'translations.vi.answers') || []) as QuestionOption[];
        if (currentLangOptions.length > dragIndex) {
          const newOptions = [...currentLangOptions];
          const draggedOption = newOptions[dragIndex];
          newOptions.splice(dragIndex, 1);
          newOptions.splice(hoverIndex, 0, draggedOption);
          setValue(path, newOptions, { shouldValidate: true, shouldDirty: true });
        }
      });
    },
    [getValues, setValue]
  );

  // Đánh dấu đáp án đúng (đồng bộ các ngôn ngữ)
  const handleMarkCorrect = React.useCallback(
    (index: number) => {
      SUPPORTED_LANGUAGES.forEach(lang => {
        const path = `translations.${lang.code}.answers`;
        const currentLangOptions = (getValues(path as 'translations.vi.answers') || []) as QuestionOption[];
        const updatedOptions = currentLangOptions.map((opt, i) => ({
          ...opt,
          isCorrect: i === index,
        }));
        setValue(path, updatedOptions, { shouldValidate: true, shouldDirty: true });
      });
      if (rootError) {
        clearErrors('root.correctOption');
      }
    },
    [getValues, setValue, rootError, clearErrors]
  );

  const handleAddOption = React.useCallback(() => {
    append(createEmptyQuestionOption());
    SUPPORTED_LANGUAGES.forEach(lang => {
      if (lang.code !== langCode) {
        const path = `translations.${lang.code}.answers`;
        const otherOptions = (getValues(path as 'translations.vi.answers') || []) as QuestionOption[];
        setValue(path, [...otherOptions, createEmptyQuestionOption()], { shouldDirty: true });
      }
    });
  }, [append, langCode, getValues, setValue]);

  const handleRemoveOption = React.useCallback((indexToRemove: number) => {
    remove(indexToRemove);
    SUPPORTED_LANGUAGES.forEach(lang => {
      if (lang.code !== langCode) {
        const path = `translations.${lang.code}.answers`;
        const otherOptions = (getValues(path as 'translations.vi.answers') || []) as QuestionOption[];
        const newOptions = otherOptions.filter((_, idx) => idx !== indexToRemove);
        setValue(path, newOptions, { shouldDirty: true, shouldValidate: true });
      }
    });
  }, [remove, langCode, getValues, setValue]);

  const getOptionLabel = (index: number) => String.fromCharCode(65 + index);

  return (
    <Card 
      id="options-section"
      title="Danh sách đáp án" 
      extra={
        <Button 
          type="dashed" 
          icon={<PlusOutlined />} 
          onClick={handleAddOption}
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
            namePrefix={`${optionsFieldName}.${index}`}
            index={index}
            moveOption={moveOption}
            control={control}
            errors={errors}
            watchedOptions={watchedOptions}
            handleMarkCorrect={handleMarkCorrect}
            getOptionLabel={getOptionLabel}
            onRemove={handleRemoveOption}
            canRemove={fields.length > 2} // Minimum 2 options required
            annotations={optionAnnotatedTerms[String(index)] || []}
            dictionaryDefinitions={dictionaryDefinitionMap}
            onTextSelection={(e, idx) => {
              // TODO: Wire up text selection to context for annotation mapping
              console.log('Selected option text', idx);
            }}
            onAnnotationClick={(payload, idx) => {
              if (typeof handleAnnotationTermClick === 'function') {
                handleAnnotationTermClick(payload, 'OPTION', idx);
              }
            }}
            onLiveTextChange={(_idx, _val) => {
              // TODO: Live text change handling for TTS updates
            }}
          />
        ))}
      </div>
    </Card>
  );
};

export default QuestionOptionsSection;
