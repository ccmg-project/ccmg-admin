import {
    capitalizeFirstCharacter,
    normalizeOptionText,
    normalizeQuestionContent,
} from '../../utils/stringUtils';

export {
    capitalizeFirstCharacter,
    normalizeOptionText,
    normalizeQuestionContent,
};
import { apiFetch, handleResponse } from '../apiClient';

export type UploadQuestionVoiceFileParams = {
    file?: File | Blob | null;
    questionId?: string | number;
    targetType?: 'question' | 'option' | string;
    optionId?: string | number;
};

export type GenerateQuestionVoiceParams = {
    text?: string;
    voiceCode?: string;
    speedRate?: number | string;
    questionId?: string | number;
    targetType?: 'question' | 'option' | string;
    optionId?: string | number;
};

export type ApiRecord = Record<string, any>;

export const getLabel = (index: number) => String.fromCharCode(65 + index);
export const FALLBACK_TEMPLATE_FILE_NAME = 'import_qbroker_template.xlsx';
export const FALLBACK_EXPORT_FILE_NAME = 'export_qbroker_questions.xlsx';
export const IMPORT_CONFIRM_POLL_INTERVAL_MS = 1500;
export const IMPORT_CONFIRM_POLL_TIMEOUT_MS = 10 * 60 * 1000;
export const QUESTION_VOICE_TTS_POLL_INTERVAL_MS = 1500;
export const QUESTION_VOICE_TTS_POLL_TIMEOUT_MS = 2 * 60 * 1000;
export const QUESTION_PAGE_FETCH_CONCURRENCY = 6;
export const QUESTION_AUDIO_CDN_BASE = String(process.env.REACT_APP_AWS_S3_CDN_URL || '').trim().replace(/\/+$/g, '');
export const QUESTION_CATEGORY_VALUES = ['CO_SO', 'CHUYEN_MON'];
export const ANNOTATION_FIELD = {
    CONTENT: 'content',
    OPTION: 'option',
    EXPLANATION: 'explanation',
};

export const getQuestionCategoryParam = (value: unknown, fallback = '') => {
    const category = String(value || '').trim();
    return QUESTION_CATEGORY_VALUES.includes(category) ? category : fallback;
};

export const resolveQuestionCategory = (record: ApiRecord = {}, fallback = 'CO_SO') => {
    return getQuestionCategoryParam(record.category, getQuestionCategoryParam(fallback, 'CO_SO'));
};

export const extractQuestionItems = (payload: any): ApiRecord[] => {
    if (Array.isArray(payload?.data?.items)) return payload.data.items;
    if (Array.isArray(payload?.data)) return payload.data;
    if (Array.isArray(payload?.items)) return payload.items;
    if (Array.isArray(payload)) return payload;
    return [];
};

export const extractQuestionTotalPages = (payload: any) => {
    const totalPages = Number(
        payload?.meta?.totalPages
        || payload?.data?.totalPages
        || 1
    );
    return Number.isFinite(totalPages) && totalPages > 0 ? totalPages : 1;
};

export const extractQuestionTotalItems = (payload: any) => {
    const total = Number(
        payload?.meta?.total
        || payload?.data?.total
        || extractQuestionItems(payload).length
    );
    return Number.isFinite(total) && total >= 0 ? total : 0;
};

export const mapWithConcurrency = async <T, R>(
    items: T[],
    concurrency: number,
    mapper: (item: T) => Promise<R>
) => {
    const results: R[] = [];

    for (let index = 0; index < items.length; index += concurrency) {
        const batch = items.slice(index, index + concurrency);
        results.push(...await Promise.all(batch.map(mapper)));
    }

    return results;
};

export const wait = (ms: number) => new Promise((resolve) => {
    setTimeout(resolve, ms);
});

export const normalizeAsyncJobStatus = (value: unknown) => String(value || '').trim().toLowerCase();
export const normalizeAudioKey = (value: unknown) => {
    const rawValue = String(value || '').trim();
    if (!rawValue) return '';

    if (/^https?:\/\//i.test(rawValue)) {
        try {
            const parsedUrl = new URL(rawValue);
            return String(parsedUrl.pathname || '').trim().replace(/^\/+/, '');
        } catch (_) {
            return '';
        }
    }

    return rawValue.replace(/^\/+/, '');
};
export const buildAudioUrlFromKey = (audioKey: string) => {
    const normalizedAudioKey = normalizeAudioKey(audioKey);
    if (!normalizedAudioKey) return '';
    if (!QUESTION_AUDIO_CDN_BASE) return '';
    return `${QUESTION_AUDIO_CDN_BASE}/${normalizedAudioKey}`;
};

export const resolveQuestionBulkAsyncResponse = async (payload: any, fallbackSuccessMessage: string) => {
    const data = payload?.data || payload;
    const mode = typeof data?.mode === 'string' ? data.mode.trim().toLowerCase() : '';
    const jobId = typeof data?.jobId === 'string' ? data.jobId.trim() : '';

    if (mode !== 'async' || !jobId) {
        return payload;
    }

    const startedAt = Date.now();
    while (Date.now() - startedAt <= IMPORT_CONFIRM_POLL_TIMEOUT_MS) {
        const jobResponse = await apiFetch(`/v1/questions/bulk-actions/jobs/${jobId}`);
        const jobPayload = await handleResponse(jobResponse);
        const jobData = jobPayload?.data || jobPayload;
        const status = typeof jobData?.status === 'string' ? jobData.status.trim().toLowerCase() : '';

        if (status === 'completed') {
            return {
                ...payload,
                message: fallbackSuccessMessage || payload?.message || 'Xử lý bulk câu hỏi thành công.',
                data: jobData?.result || null,
            };
        }

        if (status === 'failed') {
            throw new Error(jobData?.error?.message || 'Xử lý bulk câu hỏi thất bại.');
        }

        await wait(IMPORT_CONFIRM_POLL_INTERVAL_MS);
    }

    throw new Error('Hệ thống đang xử lý dữ liệu nhưng vượt thời gian chờ. Vui lòng kiểm tra lại sau ít phút.');
};

export const normalizeAnnotationField = (value: unknown) => {
    if (value === ANNOTATION_FIELD.OPTION) return ANNOTATION_FIELD.OPTION;
    if (value === ANNOTATION_FIELD.EXPLANATION) return ANNOTATION_FIELD.EXPLANATION;
    return ANNOTATION_FIELD.CONTENT;
};

export const normalizeOptionIndex = (value: unknown) => {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 0) return null;
    return parsed;
};

export const getAnnotationSourceByField = (sources: ApiRecord = {}, field: string, optionIndex: number | null = null) => {
    if (field === ANNOTATION_FIELD.EXPLANATION) {
        return typeof sources.explanation === 'string' ? sources.explanation : '';
    }
    if (field === ANNOTATION_FIELD.OPTION) {
        const index = normalizeOptionIndex(optionIndex);
        if (index === null) return '';
        return typeof sources.options?.[index] === 'string' ? sources.options[index] : '';
    }
    return typeof sources.content === 'string' ? sources.content : '';
};

export const sanitizeAnnotationsBySource = (annotations: ApiRecord[] = [], sources: ApiRecord = {}) => {
    if (!Array.isArray(annotations)) return [];

    const usedRangesByField = new Map<string, Set<string>>();
    const getUsedRanges = (fieldKey: string) => {
        if (!usedRangesByField.has(fieldKey)) {
            usedRangesByField.set(fieldKey, new Set());
        }
        return usedRangesByField.get(fieldKey);
    };

    return annotations
        .map((item) => {
            const field = normalizeAnnotationField(item?.field);
            const optionIndex = field === ANNOTATION_FIELD.OPTION
                ? normalizeOptionIndex(item?.optionIndex)
                : null;
            if (field === ANNOTATION_FIELD.OPTION && optionIndex === null) return null;

            const source = getAnnotationSourceByField(sources, field, optionIndex);
            const sourceLength = source.length;
            const sourceLower = source.toLowerCase();
            const fieldKey = field === ANNOTATION_FIELD.OPTION
                ? `${ANNOTATION_FIELD.OPTION}:${optionIndex}`
                : field;
            const usedRanges = getUsedRanges(fieldKey);
            const term = normalizeQuestionContent(item?.term);
            const dictionaryId = typeof item?.dictionaryId === 'string' ? item.dictionaryId.trim() : '';
            if (!term) return null;

            let startIndex = Number(item?.startIndex);
            let endIndex = Number(item?.endIndex);
            const hasValidRange =
                Number.isInteger(startIndex) &&
                Number.isInteger(endIndex) &&
                startIndex >= 0 &&
                endIndex > startIndex &&
                (!source || endIndex <= sourceLength);

            if (!hasValidRange && source) {
                const termLower = term.toLowerCase();
                let searchFrom = 0;
                let foundRange = null as any;

                while (searchFrom < sourceLength) {
                    const foundAt = sourceLower.indexOf(termLower, searchFrom);
                    if (foundAt < 0) break;

                    const candidateStart = foundAt;
                    const candidateEnd = foundAt + term.length;
                    const rangeKey = `${candidateStart}:${candidateEnd}`;

                    if (!usedRanges.has(rangeKey)) {
                        foundRange = { startIndex: candidateStart, endIndex: candidateEnd };
                        break;
                    }

                    searchFrom = foundAt + 1;
                }

                if (foundRange) {
                    startIndex = foundRange.startIndex;
                    endIndex = foundRange.endIndex;
                }
            }

            if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex)) return null;
            if (startIndex < 0 || endIndex <= startIndex) return null;
            if (source && endIndex > sourceLength) return null;

            const rangeKey = `${startIndex}:${endIndex}`;
            if (usedRanges.has(rangeKey)) return null;
            usedRanges.add(rangeKey);

            const termFromRange = source
                ? normalizeQuestionContent(source.slice(startIndex, endIndex))
                : '';
            const normalizedTerm = termFromRange || term;
            if (!normalizedTerm) return null;

            const normalizedItem: ApiRecord = {
                term: normalizedTerm,
                dictionaryId,
                startIndex,
                endIndex,
                field,
            };
            if (field === ANNOTATION_FIELD.OPTION) {
                normalizedItem.optionIndex = optionIndex;
            }
            return normalizedItem;
        })
        .filter((item): item is ApiRecord => Boolean(item))
        .sort((a, b) => {
            const order: any = {
                [ANNOTATION_FIELD.CONTENT]: 0,
                [ANNOTATION_FIELD.OPTION]: 1,
                [ANNOTATION_FIELD.EXPLANATION]: 2,
            };
            if (order[a.field] !== order[b.field]) return order[a.field] - order[b.field];
            if ((a.optionIndex ?? -1) !== (b.optionIndex ?? -1)) return (a.optionIndex ?? -1) - (b.optionIndex ?? -1);
            if (a.startIndex !== b.startIndex) return a.startIndex - b.startIndex;
            return a.endIndex - b.endIndex;
        });
};

export const normalizeIncomingAnnotations = (annotations: any = []) => {
    if (!Array.isArray(annotations)) return [];

    return annotations
        .map((item) => {
            const field = normalizeAnnotationField(item?.field);
            const optionIndex = field === ANNOTATION_FIELD.OPTION
                ? normalizeOptionIndex(item?.optionIndex)
                : null;
            const term = typeof item?.term === 'string' ? item.term.trim() : '';
            const dictionaryId = typeof item?.dictionaryId === 'string' ? item.dictionaryId.trim() : '';
            const rawStart = Number(item?.startIndex);
            const rawEnd = Number(item?.endIndex);
            const startIndex = Number.isInteger(rawStart) && rawStart >= 0 ? rawStart : null;
            const endIndex = Number.isInteger(rawEnd) && rawEnd > (startIndex ?? -1) ? rawEnd : null;

            if (!term) return null;
            if (field === ANNOTATION_FIELD.OPTION && optionIndex === null) return null;

            return {
                term,
                dictionaryId,
                startIndex,
                endIndex,
                field,
                ...(field === ANNOTATION_FIELD.OPTION ? { optionIndex } : {}),
            };
        })
        .filter(Boolean)
        .sort((a: any, b: any) => {
            const order: any = {
                [ANNOTATION_FIELD.CONTENT]: 0,
                [ANNOTATION_FIELD.OPTION]: 1,
                [ANNOTATION_FIELD.EXPLANATION]: 2,
            };
            if (order[a.field] !== order[b.field]) return order[a.field] - order[b.field];
            if ((a.optionIndex ?? -1) !== (b.optionIndex ?? -1)) return (a.optionIndex ?? -1) - (b.optionIndex ?? -1);
            const aStart = Number.isInteger(a.startIndex) ? a.startIndex : Number.MAX_SAFE_INTEGER;
            const bStart = Number.isInteger(b.startIndex) ? b.startIndex : Number.MAX_SAFE_INTEGER;
            if (aStart !== bStart) return aStart - bStart;
            const aEnd = Number.isInteger(a.endIndex) ? a.endIndex : Number.MAX_SAFE_INTEGER;
            const bEnd = Number.isInteger(b.endIndex) ? b.endIndex : Number.MAX_SAFE_INTEGER;
            return aEnd - bEnd;
        });
};

export const mapOptionsFromFirestore = (apiQuestion: any) => {
    if (Array.isArray(apiQuestion.options) && apiQuestion.options.length > 0) {
        return apiQuestion.options.map((opt: any, idx: number) => ({
            audioUrl: String(opt.audioPresignedUrl || opt.audioUrl || '').trim() || buildAudioUrlFromKey(opt.audioKey),
            id: opt._id || opt.id || `opt-${idx}`,
            _id: opt._id || opt.id || '',
            text: opt.text || '',
            label: opt.key || getLabel(idx),
            isCorrect: Boolean(opt.isCorrect),
            audioKey: normalizeAudioKey(opt.audioKey),
        }));
    }

    return Array(4).fill(null).map((_, idx) => ({
        id: `new-${idx}`,
        _id: '',
        text: '',
        label: getLabel(idx),
        isCorrect: false,
        audioKey: '',
        audioUrl: '',
    }));
};

export const mapQuestionFromApi = (apiQuestion: any, category: string) => {
    const mappedOptions = mapOptionsFromFirestore(apiQuestion);
    const resolvedCategory = resolveQuestionCategory(apiQuestion, category || 'CO_SO');
    return {
        id: apiQuestion._id || apiQuestion.id,
        type: 'multiple-choice',
        content: apiQuestion.content || '',
        options: mappedOptions,
        keywords: Array.isArray(apiQuestion.keywords) ? apiQuestion.keywords : [],
        category: resolvedCategory,
        annotations: normalizeIncomingAnnotations(apiQuestion.annotations),
        isVerified: Boolean(apiQuestion.isVerified),
        explanation: apiQuestion.explanation || '',
        youtubeUrl: apiQuestion.youtubeUrl || '',
        audioKey: normalizeAudioKey(apiQuestion.audioKey),
        audioUrl: String(apiQuestion.audioPresignedUrl || apiQuestion.audioUrl || '').trim()
            || buildAudioUrlFromKey(apiQuestion.audioKey),
        topicNumber: apiQuestion.topicNumber ? Number(apiQuestion.topicNumber) : null,
        status: String(apiQuestion.status || 'active').trim() || 'active',
        usedInExams: Array.isArray(apiQuestion.usedInExams) ? apiQuestion.usedInExams : [],
        isLawUpdating: Boolean(apiQuestion.isLawUpdating),
        isPriority: Boolean(apiQuestion.isPriority),
        createdAt: apiQuestion.createdAt ? new Date(apiQuestion.createdAt) : new Date(),
        updatedAt: apiQuestion.updatedAt ? new Date(apiQuestion.updatedAt) : new Date(),
        lastEditedBy: apiQuestion.lastEditedBy || null,
    };
};

export const mapEssayFromApi = (apiEssay: any, category: string) => {
    const resolvedCategory = resolveQuestionCategory(apiEssay, category || 'CO_SO');
    return {
        id: apiEssay._id || apiEssay.id,
        type: 'essay',
        content: apiEssay.content || '',
        category: resolvedCategory,
        topicNumber: apiEssay.topicNumber ? Number(apiEssay.topicNumber) : null,
        annotations: normalizeIncomingAnnotations(apiEssay.annotations),
        keywords: Array.isArray(apiEssay.keywords) ? apiEssay.keywords : [],
        isVerified: Boolean(apiEssay.isVerified),
        usedInExams: Array.isArray(apiEssay.usedInExams) ? apiEssay.usedInExams : [],
        isLawUpdating: Boolean(apiEssay.isLawUpdating),
        isPriority: Boolean(apiEssay.isPriority),
        createdAt: apiEssay.createdAt ? new Date(apiEssay.createdAt) : new Date(),
        updatedAt: apiEssay.updatedAt ? new Date(apiEssay.updatedAt) : new Date(),
        lastEditedBy: apiEssay.lastEditedBy || null,
    };
};

export const buildMultipleChoicePayload = (question: any) => {
    const normalizedContent = capitalizeFirstCharacter(normalizeQuestionContent(question.content));
    const normalizedOptions = question.options.map((opt: any, idx: number) => {
        const optionKey = opt.key || opt.label || getLabel(idx);
        const optionId = String(opt?._id || opt?.id || opt?.optionId || '').trim();

        return {
            ...(optionId ? { _id: optionId, id: optionId, optionId } : {}),
            text: normalizeOptionText(opt.text, optionKey),
            isCorrect: opt.isCorrect,
            key: optionKey,
            audioKey: normalizeAudioKey(opt?.audioKey),
        };
    });

    return {
        content: normalizedContent,
        options: normalizedOptions,
        isLawUpdating: Boolean(question.isLawUpdating),
        isPriority: Boolean(question.isPriority),
        status: String(question.status || 'active').trim() || 'active',
        annotations: sanitizeAnnotationsBySource(question.annotations, {
            content: normalizedContent,
            explanation: question.explanation || '',
            options: normalizedOptions.map((option: any) => option.text || ''),
        }),
        explanation: question.explanation || '',
        youtubeUrl: question.youtubeUrl || question.explanationUrl || '',
        audioKey: normalizeAudioKey(question.audioKey),
        category: getQuestionCategoryParam(question.category, 'CO_SO'),
        topicNumber: question.topicNumber ? Number(question.topicNumber) : null,
    };
};

export const buildEssayPayload = (question: any) => {
    const normalizedContent = capitalizeFirstCharacter(normalizeQuestionContent(question.content));
    return {
        content: normalizedContent,
        category: getQuestionCategoryParam(question.category, 'CO_SO'),
        keywords: Array.isArray(question.keywords) ? question.keywords : [],
        isVerified: Boolean(question.isVerified),
        isLawUpdating: Boolean(question.isLawUpdating),
        tag: question.tag || '',
    };
};

export const isApprovalQueuePayload = (payload: any) => {
    const requestId = payload?.data?.requestId;
    const status = payload?.data?.status;
    return Boolean(requestId && status);
};
