import { apiFetch, handleResponse } from 'shared/api/apiClient';
import {
    buildEssayPayload,
    buildMultipleChoicePayload,
    extractQuestionItems,
    extractQuestionTotalItems,
    extractQuestionTotalPages,
    getLabel,
    getQuestionCategoryParam,
    isApprovalQueuePayload,
    mapEssayFromApi,
    mapQuestionFromApi,
    mapWithConcurrency,
    normalizeOptionText,
    normalizeQuestionContent,
    QUESTION_PAGE_FETCH_CONCURRENCY,
} from './questionUtils';
import type { ApiRecord } from './questionUtils';
import { listEssayQuestions } from './questionEssayApi';
import { commitQuestionVoiceTtsJob } from './questionVoiceApi';
import { validateApi } from 'shared/api/validate';
import { questionApiItemSchema, questionApiListSchema } from './questionSchemas';

type PendingVoiceCommit = {
    jobId: string;
    targetType: 'question' | 'option';
    optionId: string;
};

type DuplicateCheckOption = {
    key?: string;
    label?: string;
    text?: string;
    audioKey?: string;
};

type MultipleChoiceSavePayload = ReturnType<typeof buildMultipleChoicePayload> & {
    audioKey?: string;
    options?: ApiRecord[];
};

const fetchQuestionPage = async (category = '', page = 1, limit = 100) => {
    const normalizedCategory = getQuestionCategoryParam(category, '');
    const query = new URLSearchParams({
        page: String(page),
        limit: String(limit),
    });

    if (normalizedCategory) {
        query.set('category', normalizedCategory);
    }

    const response = await apiFetch(`/v1/questions?${query.toString()}`);
    return handleResponse(response);
};

const mapQuestionsForCategory = (questions: ApiRecord[], category = '') => (
    questions.map((question) => mapQuestionFromApi(
        question,
        category || getQuestionCategoryParam(question.category, 'CO_SO')
    ))
);

const fetchQuestionPages = async (category = '') => {
    const normalizedCategory = getQuestionCategoryParam(category, '');
    const firstPayload = await fetchQuestionPage(normalizedCategory, 1);
    const totalPages = extractQuestionTotalPages(firstPayload);
    const questions = [...extractQuestionItems(firstPayload)];

    if (totalPages <= 1) {
        return questions;
    }

    const remainingPages = Array.from({ length: totalPages - 1 }, (_, index) => index + 2);
    const remainingPayloads = await mapWithConcurrency(
        remainingPages,
        QUESTION_PAGE_FETCH_CONCURRENCY,
        (page) => fetchQuestionPage(normalizedCategory, page)
    );
    remainingPayloads.forEach((payload) => {
        questions.push(...extractQuestionItems(payload));
    });

    return questions;
};

export const listQuestionFirstPageByCategory = async (category = '') => {
    const normalizedCategory = getQuestionCategoryParam(category, '');
    const payload = await fetchQuestionPage(normalizedCategory, 1);

    // Validate raw items as a side effect (log-based); the client re-maps via mapQuestionFromApi.
    validateApi(questionApiListSchema, extractQuestionItems(payload), 'questions.listQuestionFirstPageByCategory');

    return {
        items: mapQuestionsForCategory(extractQuestionItems(payload), normalizedCategory),
        total: extractQuestionTotalItems(payload),
        totalPages: extractQuestionTotalPages(payload),
    };
};

export const listQuestionRemainingPagesByCategory = async (category = '', totalPages: number | string = 1) => {
    const normalizedCategory = getQuestionCategoryParam(category, '');
    const normalizedTotalPages = Math.max(Number(totalPages) || 1, 1);
    if (normalizedTotalPages <= 1) return [];

    const remainingPages = Array.from({ length: normalizedTotalPages - 1 }, (_, index) => index + 2);
    const remainingPayloads = await mapWithConcurrency(
        remainingPages,
        QUESTION_PAGE_FETCH_CONCURRENCY,
        (page) => fetchQuestionPage(normalizedCategory, page)
    );
    const questions = remainingPayloads.flatMap((payload) => extractQuestionItems(payload));

    return mapQuestionsForCategory(questions, normalizedCategory);
};

export const listQuestionsByCategory = async (category = '') => {
    try {
        const normalizedCategory = getQuestionCategoryParam(category, '');
        const questions = await fetchQuestionPages(normalizedCategory);

        validateApi(questionApiListSchema, questions, 'questions.listQuestionsByCategory');
        return mapQuestionsForCategory(questions, normalizedCategory);
    } catch (error) {
        console.error(`Lỗi khi lấy câu hỏi ${category}:`, error);
        return [];
    }
};

export const getQuestionById = async (questionId: string, category?: string, type = 'multiple-choice') => {
    if (type === 'essay') {
        const response = await apiFetch(`/v1/essays/${questionId}`);
        const payload = await handleResponse(response);
        validateApi(questionApiItemSchema, payload?.data ?? {}, 'questions.getQuestionById.essay');
        return mapEssayFromApi(payload?.data ?? {}, payload?.data?.category);
    }

    const response = await apiFetch(`/v1/questions/${questionId}`);
    const payload = await handleResponse(response);
    validateApi(questionApiItemSchema, payload?.data ?? {}, 'questions.getQuestionById');
    return mapQuestionFromApi(payload?.data ?? {}, category);
};

export const createOrUpdateQuestion = async (question: ApiRecord) => {
    const isUpdate = Boolean(question.id);

    if (question.type === 'essay') {
        const body = buildEssayPayload(question);
        const url = isUpdate ? `/v1/essays/${question.id}` : '/v1/essays';
        const method = isUpdate ? 'PATCH' : 'POST';

        const response = await apiFetch(url, {
            method,
            body: JSON.stringify(body),
        });
        const payload = await handleResponse(response);
        if (isApprovalQueuePayload(payload)) {
            return {
                queued: true,
                message: payload.message || 'Đã gửi yêu cầu chờ duyệt.',
                request: payload.data,
            };
        }
        return mapEssayFromApi(payload?.data ?? {}, question.category);
    }

    const resolvedCategory = getQuestionCategoryParam(question.category, 'CO_SO');
    const body: MultipleChoiceSavePayload = buildMultipleChoicePayload(question);
    const pendingVoiceJobId = String(question.pendingVoiceJobId || '').trim();
    const pendingVoiceCommits = Array.isArray(question.pendingVoiceCommits)
        ? question.pendingVoiceCommits
        : [];
    const normalizedPendingVoiceCommits = pendingVoiceCommits
        .map((item: ApiRecord): PendingVoiceCommit | null => {
            const normalizedJobId = String(item?.jobId || '').trim();
            if (!normalizedJobId) return null;
            const normalizedTargetType = String(item?.targetType || 'question').trim().toLowerCase() === 'option'
                ? 'option'
                : 'question';
            const normalizedOptionId = String(item?.optionId || '').trim();
            if (normalizedTargetType === 'option' && !normalizedOptionId) return null;
            return {
                jobId: normalizedJobId,
                targetType: normalizedTargetType,
                optionId: normalizedOptionId,
            };
        })
        .filter((item): item is PendingVoiceCommit => Boolean(item));

    if (pendingVoiceJobId && !normalizedPendingVoiceCommits.some((item) => item?.targetType === 'question')) {
        normalizedPendingVoiceCommits.unshift({
            jobId: pendingVoiceJobId,
            targetType: 'question',
            optionId: '',
        });
    }

    if (normalizedPendingVoiceCommits.length > 0) {
        if (!isUpdate) {
            throw new Error('Chỉ có thể lưu audio tự động cho câu hỏi đã có ID.');
        }

        const optionAudioKeyMap = new Map();
        for (const commitItem of normalizedPendingVoiceCommits) {
            if (!commitItem) continue;
            const committedVoice = await commitQuestionVoiceTtsJob({
                jobId: commitItem.jobId,
                questionId: question.id,
                targetType: commitItem.targetType,
                optionId: commitItem.optionId,
            });
            if (commitItem.targetType === 'option') {
                optionAudioKeyMap.set(commitItem.optionId, committedVoice.audioKey);
                continue;
            }
            body.audioKey = committedVoice.audioKey;
        }

        if (optionAudioKeyMap.size > 0 && Array.isArray(body.options)) {
            body.options = body.options.map((option: ApiRecord) => {
                const optionId = String(option?._id || option?.id || option?.optionId || '').trim();
                if (!optionId) return option;
                const committedAudioKey = optionAudioKeyMap.get(optionId);
                if (!committedAudioKey) return option;
                return {
                    ...option,
                    audioKey: committedAudioKey,
                };
            });
        }
    }
    const url = isUpdate ? `/v1/questions/${question.id}` : '/v1/questions';
    const method = isUpdate ? 'PUT' : 'POST';

    const response = await apiFetch(url, {
        method,
        body: JSON.stringify(body),
    });
    const payload = await handleResponse(response);
    if (isApprovalQueuePayload(payload)) {
        return {
            queued: true,
            message: payload.message || 'Đã gửi yêu cầu chờ duyệt.',
            request: payload.data,
        };
    }
    return mapQuestionFromApi(payload?.data ?? {}, resolvedCategory);
};

export const deleteQuestion = async (category: string, questionId: string, type = 'multiple-choice') => {
    if (type === 'essay') {
        const response = await apiFetch(`/v1/essays/${questionId}`, { method: 'DELETE' });
        const payload = await handleResponse(response);
        if (isApprovalQueuePayload(payload)) {
            return {
                queued: true,
                message: payload.message || 'Đã gửi yêu cầu xóa chờ duyệt.',
                request: payload.data,
            };
        }
        return payload;
    }
    const response = await apiFetch(`/v1/questions/${questionId}`, { method: 'DELETE' });
    const payload = await handleResponse(response);
    if (isApprovalQueuePayload(payload)) {
        return {
            queued: true,
            message: payload.message || 'Đã gửi yêu cầu xóa chờ duyệt.',
            request: payload.data,
        };
    }
    return payload;
};

export const checkDuplicate = async (content: string, type: string, category: string, excludeId: string | null = null, options: DuplicateCheckOption[] = [], correctAnswerId?: string) => {
    const normalizedContent = normalizeQuestionContent(content);
    const normalizedCategory = getQuestionCategoryParam(category, 'CO_SO');
    const normalizedOptions = Array.isArray(options)
        ? options.map((option, index) => {
            const key = option?.key || option?.label || getLabel(index);
            return {
                id: key,
                text: normalizeOptionText(option?.text, key),
                audioKey: option?.audioKey || '',
            };
        })
        .filter(opt => opt.text || opt.audioKey)
        : [];
    const normalizedExcludeId = String(excludeId || '').trim();

    if (type === 'essay') {
        const essays = await listEssayQuestions(normalizedCategory);
        return {
            exists: essays.some((essay: ApiRecord) => (
                String(essay.id || '') !== normalizedExcludeId &&
                normalizeQuestionContent(essay.translations?.vi?.content || essay.content) === normalizedContent
            )),
        };
    }

    const response = await apiFetch('/v1/questions/check-duplicate', {
        method: 'POST',
        body: JSON.stringify({
            translations: {
                vi: {
                    content: normalizedContent,
                    answers: normalizedOptions,
                }
            },
            category: normalizedCategory,
            ...(normalizedExcludeId ? { excludeId: normalizedExcludeId } : {}),
            ...(correctAnswerId ? { correctAnswerId } : {}),
        }),
    });
    const payload = await handleResponse(response);
    return payload?.data || { exists: false };
};

export const checkQuestionUsage = async (category: string, questionId: string, type = 'multiple-choice') => {
    if (type === 'essay') {
        return { data: { isUsed: false, usedInExams: [] } };
    }
    const response = await apiFetch(`/v1/categories/${category}/questions/${questionId}/usage`);
    return handleResponse(response);
};

export const getQuestionExamHistoryUsage = async (category: string, questionId: string) => {
    const response = await apiFetch(`/v1/categories/${category}/questions/${questionId}/exam-histories/usage`);
    return handleResponse(response);
};
