import { useCallback, useEffect, useRef } from 'react';
import { useForm, UseFormReturn } from 'react-hook-form';
import { createEmptyQuestionOption, ensureMinimumQuestionOptions } from '../utils/questionOptionUtils';
import { stripAnnotationMarkup } from '../components/QuestionList/annotatedTextUtils';
import { QuestionDynamicValue, QuestionOption, QuestionRecord, QuestionTranslation } from '../types';
import { SUPPORTED_LANGUAGES } from '../constants';

export interface QuestionFormValues {
  type: string;
  translations: Record<string, QuestionTranslation>;
  group: string;
  category: string;
  topicNumber: string;
  keywords: string[];
  isVerified: boolean;
  explanationUrl: string;
  [key: string]: QuestionDynamicValue; // Allow other fields from draft
}

export interface UseQuestionFormReturn {
  formMethods: UseFormReturn<QuestionFormValues>;
  createEmptyOption: () => QuestionOption;
  questionType: string;
}

const useQuestionForm = (draft: QuestionRecord | null, onDraftChange?: (values: QuestionFormValues) => void): UseQuestionFormReturn => {
  // Tạo option rỗng từ helper chung để đồng nhất shape đáp án trong toàn module câu hỏi.
  const createEmptyOption = useCallback(createEmptyQuestionOption, []);

  // Chuyển draft thành giá trị form
  const buildFormValuesFromDraft = useCallback(
    (sourceDraft: QuestionRecord | null): QuestionFormValues => {
      const isMultipleChoice = (sourceDraft?.type ?? 'multiple-choice') === 'multiple-choice';

      // Khởi tạo các ngôn ngữ mặc định dựa trên cấu hình SUPPORTED_LANGUAGES
      const defaultTranslations: Record<string, QuestionTranslation> = {};
      SUPPORTED_LANGUAGES.forEach((lang) => {
        defaultTranslations[lang.code] = {
          content: '',
          explanation: '',
          answers: isMultipleChoice ? ensureMinimumQuestionOptions([]) : [],
          audioKey: '',
        };
      });

      if (!sourceDraft) {
        return {
          type: 'multiple-choice',
          translations: defaultTranslations,
          group: '',
          category: '',
          topicNumber: '',
          keywords: [],
          isVerified: false,
          explanationUrl: '',
        };
      }

      // Xây dựng lại translations từ draft truyền vào, nếu thiếu sẽ lấy mặc định
      const mappedTranslations: Record<string, QuestionTranslation> = {};
      SUPPORTED_LANGUAGES.forEach((lang) => {
        const sourceLangData = sourceDraft.translations?.[lang.code] || {};
        let rawAnswers = sourceLangData.answers && sourceLangData.answers.length > 0 ? sourceLangData.answers : [];
        
        // Restore isCorrect from correctAnswerId
        if (isMultipleChoice && sourceDraft.correctAnswerId && rawAnswers.length > 0) {
           rawAnswers = rawAnswers.map((ans: QuestionRecord, idx: number) => ({
             ...ans,
             isCorrect: (ans.id === sourceDraft.correctAnswerId) || (ans.key === sourceDraft.correctAnswerId) || (String.fromCharCode(65 + idx) === sourceDraft.correctAnswerId)
           }));
        }

        mappedTranslations[lang.code] = {
          content: stripAnnotationMarkup(sourceLangData.content ?? ''),
          explanation: isMultipleChoice ? stripAnnotationMarkup(sourceLangData.explanation ?? '') : '',
          answers: isMultipleChoice
            ? ensureMinimumQuestionOptions(rawAnswers).map((ans: QuestionRecord) => ({
                ...ans,
                text: stripAnnotationMarkup(ans.text ?? ''),
              }) as QuestionOption)
            : [],
          audioKey: sourceLangData.audioKey ?? '',
        };
      });

      return {
        ...sourceDraft,
        type: sourceDraft.type ?? 'multiple-choice',
        translations: mappedTranslations,
        group: sourceDraft.group || '',
        category: sourceDraft.category || '',
        topicNumber: sourceDraft.topicNumber ?? '',
        keywords: Array.isArray(sourceDraft.keywords)
          ? sourceDraft.keywords.filter((keyword: QuestionDynamicValue) => typeof keyword === 'string')
          : [],
        isVerified: Boolean(sourceDraft.isVerified),
        explanationUrl: isMultipleChoice ? sourceDraft.explanationUrl ?? '' : '',
      };
    },
    [] // Removed createEmptyOption from deps as it's not used inside
  );

  const formMethods = useForm<QuestionFormValues>({
    defaultValues: buildFormValuesFromDraft(draft),
    mode: 'onChange',
  });

  const { watch, setValue, getValues, reset, clearErrors } = formMethods;

  useEffect(() => {
    if (draft && Object.keys(draft).length > 0) {
      reset(buildFormValuesFromDraft(draft));
    }
  }, [draft, buildFormValuesFromDraft, reset]);

  const questionType = watch('type');

  // Cache để giữ nội dung khi chuyển đổi loại câu hỏi (lưu theo JSON string)
  const prevQuestionTypeRef = useRef<string>(questionType);
  const translationsCacheRef = useRef<Record<string, Record<string, QuestionTranslation>>>({ 'multiple-choice': {}, essay: {} });
  const categoryCacheRef = useRef<Record<string, string>>({ 'multiple-choice': '', essay: '' });

  // Sync form với draft
  useEffect(() => {
    const subscription = watch((formData) => {
      if (typeof onDraftChange === 'function') {
        onDraftChange(formData as QuestionFormValues);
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
      translationsCacheRef.current = {
        ...translationsCacheRef.current,
        [prevType]: JSON.parse(JSON.stringify(currentValues.translations || {})),
      };
      categoryCacheRef.current = {
        ...categoryCacheRef.current,
        [prevType]: currentValues.category ?? categoryCacheRef.current[prevType] ?? '',
      };
    }

    const cachedTranslations = translationsCacheRef.current[questionType] ?? {};
    const cachedCategory = categoryCacheRef.current[questionType] ?? '';

    // Chuyển sang trắc nghiệm
    if (questionType === 'multiple-choice' && prevType !== 'multiple-choice') {
      const nextTranslations: Record<string, QuestionTranslation> = {};
      
      SUPPORTED_LANGUAGES.forEach(lang => {
        const currentLangVal = currentValues.translations?.[lang.code] || {} as QuestionTranslation;
        const cachedLangVal = cachedTranslations[lang.code] || {} as QuestionTranslation;
        const currentAnswers = currentLangVal.answers ?? [];
        
        nextTranslations[lang.code] = {
          content: cachedLangVal.content ?? currentLangVal.content ?? '',
          explanation: currentLangVal.explanation ?? '',
          answers: currentAnswers.length > 0 ? ensureMinimumQuestionOptions(currentAnswers) : ensureMinimumQuestionOptions([]),
          audioKey: currentLangVal.audioKey ?? '',
        };
      });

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
        translations: nextTranslations,
        explanationUrl: currentValues.explanationUrl ?? '',
        category: cachedCategory,
        group: convertedGroup,
      });
      SUPPORTED_LANGUAGES.forEach(lang => clearErrors(`translations.${lang.code}.content` as Parameters<typeof clearErrors>[0]));
      clearErrors(['category']);
    }

    // Chuyển sang tự luận
    if (questionType === 'essay' && prevType !== 'essay') {
      SUPPORTED_LANGUAGES.forEach(lang => clearErrors(`translations.${lang.code}.answers` as Parameters<typeof clearErrors>[0]));
      
      const nextTranslations: Record<string, QuestionTranslation> = {};
      SUPPORTED_LANGUAGES.forEach(lang => {
        const currentLangVal = currentValues.translations?.[lang.code] || {} as QuestionTranslation;
        const cachedLangVal = cachedTranslations[lang.code] || {} as QuestionTranslation;
        
        nextTranslations[lang.code] = {
          content: cachedLangVal.content ?? currentLangVal.content ?? '',
          explanation: '',
          answers: [],
          audioKey: currentLangVal.audioKey ?? '',
        };
      });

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
      setValue('translations', nextTranslations, { shouldDirty: false, shouldValidate: false });
      setValue('category', cachedCategory, { shouldDirty: false, shouldValidate: false });
      SUPPORTED_LANGUAGES.forEach(lang => clearErrors(`translations.${lang.code}.content` as Parameters<typeof clearErrors>[0]));
      clearErrors(['category']);
    }

    prevQuestionTypeRef.current = questionType;
  }, [questionType, getValues, reset, clearErrors, setValue]);

  return {
    formMethods,
    createEmptyOption,
    questionType,
  };
};

export default useQuestionForm;
