import { useCallback, useEffect, useRef } from 'react';
import { useForm, useFieldArray, UseFormReturn, FieldArrayWithId, UseFieldArrayAppend, UseFieldArrayRemove } from 'react-hook-form';
import { createEmptyQuestionOption, ensureMinimumQuestionOptions } from '../utils/questionOptionUtils';
import { QuestionOption } from '../types'; // I'll assume we don't have types yet, I will define a generic FormValues

export interface QuestionFormValues {
  type: string;
  content: string;
  options: any[]; // Or QuestionOption[] if defined
  group: string;
  category: string;
  topicNumber: string;
  keywords: string[];
  isVerified: boolean;
  explanation: string;
  explanationUrl: string;
  [key: string]: any; // Allow other fields from draft
}

export interface UseQuestionFormReturn {
  formMethods: UseFormReturn<QuestionFormValues>;
  fields: FieldArrayWithId<QuestionFormValues, 'options', 'id'>[];
  append: UseFieldArrayAppend<QuestionFormValues, 'options'>;
  remove: UseFieldArrayRemove;
  createEmptyOption: () => any;
  questionType: string;
}

const useQuestionForm = (draft: any, onDraftChange?: (values: QuestionFormValues) => void): UseQuestionFormReturn => {
  // Tạo option rỗng từ helper chung để đồng nhất shape đáp án trong toàn module câu hỏi.
  const createEmptyOption = useCallback(createEmptyQuestionOption, []);

  // Chuyển draft thành giá trị form
  const buildFormValuesFromDraft = useCallback(
    (sourceDraft: any): QuestionFormValues => {
      if (!sourceDraft) {
        return {
          type: 'multiple-choice',
          content: '',
          options: ensureMinimumQuestionOptions([]),
          group: '',
          category: '',
          topicNumber: '',
          keywords: [],
          isVerified: false,
          explanation: '',
          explanationUrl: '',
        };
      }

      const isMultipleChoice = (sourceDraft.type ?? 'multiple-choice') === 'multiple-choice';
      return {
        ...sourceDraft,
        type: sourceDraft.type ?? 'multiple-choice',
        content: sourceDraft.content ?? '',
        group: sourceDraft.group || '',
        category: sourceDraft.category || '',
        topicNumber: sourceDraft.topicNumber ?? '',
        options: isMultipleChoice
          ? ensureMinimumQuestionOptions(sourceDraft.options && sourceDraft.options.length > 0 ? sourceDraft.options : [])
          : [],
        keywords: Array.isArray(sourceDraft.keywords)
          ? sourceDraft.keywords.filter((keyword: any) => typeof keyword === 'string')
          : [],
        isVerified: Boolean(sourceDraft.isVerified),
        explanation: isMultipleChoice ? sourceDraft.explanation ?? '' : '',
        explanationUrl: isMultipleChoice ? sourceDraft.explanationUrl ?? '' : '',
      };
    },
    [] // Removed createEmptyOption from deps as it's not used inside
  );

  const formMethods = useForm<QuestionFormValues>({
    defaultValues: buildFormValuesFromDraft(draft),
    mode: 'onChange',
  });

  const { control, watch, setValue, getValues, reset, clearErrors } = formMethods;

  useEffect(() => {
    if (draft && Object.keys(draft).length > 0) {
      reset(buildFormValuesFromDraft(draft));
    }
  }, [draft, buildFormValuesFromDraft, reset]);

  const questionType = watch('type');

  // Field array cho các đáp án
  const { fields, append, remove } = useFieldArray({
    control,
    name: 'options',
  });

  // Cache để giữ nội dung khi chuyển đổi loại câu hỏi
  const prevQuestionTypeRef = useRef<string>(questionType);
  const contentCacheRef = useRef<Record<string, string>>({ 'multiple-choice': '', essay: '' });
  const categoryCacheRef = useRef<Record<string, string>>({ 'multiple-choice': '', essay: '' });

  // Sync form với draft
  useEffect(() => {
    const subscription = watch((formData: any) => {
      if (typeof onDraftChange === 'function') {
        onDraftChange(formData);
      }
    });
    return () => subscription.unsubscribe();
  }, [watch, onDraftChange]);

  // Xử lý khi chuyển đổi giữa trắc nghiệm và tự luận
  useEffect(() => {
    const prevType = prevQuestionTypeRef.current;

    if (!questionType) {
      return;
    }

    const currentValues = getValues();
    // Lưu cache nội dung trước khi chuyển
    if (prevType) {
      contentCacheRef.current = {
        ...contentCacheRef.current,
        [prevType]: currentValues.content ?? contentCacheRef.current[prevType] ?? '',
      };
      categoryCacheRef.current = {
        ...categoryCacheRef.current,
        [prevType]: currentValues.category ?? categoryCacheRef.current[prevType] ?? '',
      };
    }

    const cachedContent = contentCacheRef.current[questionType] ?? '';
    const cachedCategory = categoryCacheRef.current[questionType] ?? '';

    // Chuyển sang trắc nghiệm
    if (questionType === 'multiple-choice' && prevType !== 'multiple-choice') {
      const currentOptions = currentValues.options ?? [];
      const nextOptions =
        currentOptions && currentOptions.length > 0
          ? ensureMinimumQuestionOptions(currentOptions)
          : ensureMinimumQuestionOptions([]);

      // Chuyển đổi group
      let convertedGroup = '';
      if (currentValues.group) {
        if (currentValues.group === 'Kiến thức chuyên môn') {
          convertedGroup = 'CHUYEN_MON';
        } else if (currentValues.group === 'Kiến thức cơ sở') {
          convertedGroup = 'CO_SO';
        } else if (currentValues.group === 'CHUYEN_MON' || currentValues.group === 'CO_SO') {
          convertedGroup = currentValues.group;
        }
      }

      reset({
        ...currentValues,
        type: 'multiple-choice',
        options: nextOptions,
        explanation: currentValues.explanation ?? '',
        explanationUrl: currentValues.explanationUrl ?? '',
        content: cachedContent,
        category: cachedCategory,
        group: convertedGroup,
      });
      clearErrors(['content', 'category']);
    }

    // Chuyển sang tự luận
    if (questionType === 'essay' && prevType !== 'essay') {
      clearErrors('options');
      if (currentValues.explanation) {
        setValue('explanation', '', { shouldDirty: false, shouldValidate: false });
      }
      if (currentValues.explanationUrl) {
        setValue('explanationUrl', '', { shouldDirty: false, shouldValidate: false });
      }
      if (!Array.isArray(currentValues.keywords)) {
        setValue('keywords', [], { shouldDirty: false, shouldValidate: false });
      }

      // Chuyển đổi group
      let convertedGroup = '';
      if (currentValues.group) {
        if (currentValues.group === 'CHUYEN_MON') {
          convertedGroup = 'Kiến thức chuyên môn';
        } else if (currentValues.group === 'CO_SO') {
          convertedGroup = 'Kiến thức cơ sở';
        } else if (currentValues.group === 'Kiến thức chuyên môn' || currentValues.group === 'Kiến thức cơ sở') {
          convertedGroup = currentValues.group;
        }
      }

      setValue('group', convertedGroup, { shouldDirty: false, shouldValidate: false });
      clearErrors(['keywords', 'group']);
      setValue('content', cachedContent, { shouldDirty: false, shouldValidate: false });
      setValue('category', cachedCategory, { shouldDirty: false, shouldValidate: false });
      clearErrors(['content', 'category']);
    }

    prevQuestionTypeRef.current = questionType;
  }, [questionType, getValues, reset, clearErrors, setValue]);

  return {
    formMethods,
    fields,
    append,
    remove,
    createEmptyOption,
    questionType,
  };
};

export default useQuestionForm;
