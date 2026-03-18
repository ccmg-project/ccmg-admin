// Hook quản lý form câu hỏi - xử lý chung cho cả trắc nghiệm và tự luận
import { useCallback, useEffect, useRef } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';

const useQuestionForm = (draft, onDraftChange) => {
    // Tạo 1 option trống
    const createEmptyOption = useCallback(() => {
        return {
            id: `opt-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            text: '',
            isCorrect: false,
            label: null,
        };
    }, []);

    // Chuyển draft thành giá trị form
    const buildFormValuesFromDraft = useCallback(
        (sourceDraft) => {
            if (!sourceDraft) {
                return {
                    type: 'multiple-choice',
                    content: '',
                    options: [createEmptyOption(), createEmptyOption(), createEmptyOption(), createEmptyOption()],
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
                type: sourceDraft.type ?? 'multiple-choice',
                content: sourceDraft.content ?? '',
                group: sourceDraft.group || '',
                category: isMultipleChoice ? '' : (sourceDraft.category || ''),
                topicNumber: sourceDraft.topicNumber ?? '',
                options: isMultipleChoice
                    ? (() => {
                        const existing = sourceDraft.options && sourceDraft.options.length > 0 ? sourceDraft.options : [];
                        const padded = [...existing];
                        while (padded.length < 4) {
                            padded.push(createEmptyOption());
                        }
                        return padded.slice(0, 4).map((option) => ({
                            id: option.id || createEmptyOption().id,
                            label: option.label ?? null,
                            text: option.text ?? '',
                            isCorrect: Boolean(option.isCorrect),
                        }));
                    })()
                    : [],
                keywords: Array.isArray(sourceDraft.keywords)
                    ? sourceDraft.keywords.filter((keyword) => typeof keyword === 'string')
                    : [],
                isVerified: Boolean(sourceDraft.isVerified),
                explanation: isMultipleChoice ? sourceDraft.explanation ?? '' : '',
                explanationUrl: isMultipleChoice ? sourceDraft.explanationUrl ?? '' : '',
            };
        },
        [createEmptyOption]
    );

    const formMethods = useForm({
        defaultValues: buildFormValuesFromDraft(draft),
        mode: 'onChange',
    });

    const { control, watch, setValue, getValues, reset, clearErrors } = formMethods;

    const questionType = watch('type');

    // Field array cho các đáp án
    const { fields, append, remove } = useFieldArray({
        control,
        name: 'options',
    });

    // Cache để giữ nội dung khi chuyển đổi loại câu hỏi
    const prevQuestionTypeRef = useRef(questionType);
    const contentCacheRef = useRef({ 'multiple-choice': '', essay: '' });
    const categoryCacheRef = useRef({ 'multiple-choice': '', essay: '' });

    // Sync form với draft
    useEffect(() => {
        const subscription = watch((formData) => {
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
                    ? currentOptions.length < 4
                        ? [...currentOptions, ...Array(4 - currentOptions.length).fill(null).map(() => createEmptyOption())]
                        : currentOptions.slice(0, 4)
                    : [createEmptyOption(), createEmptyOption(), createEmptyOption(), createEmptyOption()];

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
                category: '',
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
    }, [questionType, getValues, reset, createEmptyOption, clearErrors, setValue]);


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
