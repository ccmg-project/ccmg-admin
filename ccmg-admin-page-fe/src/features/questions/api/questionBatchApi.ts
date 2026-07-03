import { apiFetch, handleResponse } from 'shared/api/apiClient';
import {
    resolveQuestionBulkAsyncResponse,
    IMPORT_CONFIRM_POLL_INTERVAL_MS,
    IMPORT_CONFIRM_POLL_TIMEOUT_MS,
    wait,
    isApprovalQueuePayload,
} from './questionUtils';
import type { ApiRecord } from './questionUtils';

export const syncQuestionExamHistories = async (category: string, questionId: string) => {
    const response = await apiFetch(`/v1/categories/${category}/questions/${questionId}/exam-histories/sync`, {
        method: 'POST',
        body: JSON.stringify({ async: true }),
    });

    const payload = await handleResponse(response);
    if (isApprovalQueuePayload(payload)) {
        return {
            queued: true,
            message: payload.message || 'Đã gửi yêu cầu đồng bộ lịch sử thi, chờ duyệt.',
            request: payload.data,
        };
    }

    const data = payload?.data || payload;
    const mode = typeof data?.mode === 'string' ? data.mode.trim().toLowerCase() : '';
    const jobId = typeof data?.jobId === 'string' ? data.jobId.trim() : '';

    if (mode !== 'async' || !jobId) {
        return payload;
    }

    const startedAt = Date.now();
    while (Date.now() - startedAt <= IMPORT_CONFIRM_POLL_TIMEOUT_MS) {
        const jobResponse = await apiFetch(`/v1/categories/${category}/questions/${questionId}/exam-histories/sync/jobs/${jobId}`);
        const jobPayload = await handleResponse(jobResponse);
        const jobData = jobPayload?.data || jobPayload;
        const status = typeof jobData?.status === 'string' ? jobData.status.trim().toLowerCase() : '';

        if (status === 'completed') {
            return {
                ...payload,
                message: jobPayload?.message || payload?.message || 'Đã đồng bộ snapshot câu hỏi vào lịch sử thi.',
                data: jobData?.result || null,
            };
        }

        if (status === 'failed') {
            throw new Error(jobData?.error?.message || 'Đồng bộ snapshot câu hỏi thất bại.');
        }

        await wait(IMPORT_CONFIRM_POLL_INTERVAL_MS);
    }

    throw new Error('Hệ thống đang xử lý đồng bộ nhưng vượt thời gian chờ. Vui lòng kiểm tra lại sau ít phút.');
};

export const bulkUpdateQuestionTopicNumber = async (questionIds: string[] = [], topicNumber: number | string) => {
    const normalizedQuestionIds = Array.isArray(questionIds)
        ? questionIds.map((item) => String(item || '').trim()).filter(Boolean)
        : [];
    if (normalizedQuestionIds.length === 0) {
        throw new Error('Vui lòng chọn ít nhất 1 câu hỏi.');
    }

    const parsedTopicNumber = Number(topicNumber);
    if (!Number.isInteger(parsedTopicNumber) || parsedTopicNumber < 1 || parsedTopicNumber > 14) {
        throw new Error('Vui lòng chọn chuyên đề hợp lệ (1-14).');
    }

    const response = await apiFetch('/v1/questions/topic-number/bulk-update', {
        method: 'POST',
        body: JSON.stringify({
            questionIds: normalizedQuestionIds,
            topicNumber: parsedTopicNumber,
            async: true,
        }),
    });

    const payload = await handleResponse(response);
    return resolveQuestionBulkAsyncResponse(payload, 'Đã xử lý cập nhật chuyên đề hàng loạt.');
};

export const bulkUpdateQuestionStatus = async (questionIds: string[] = [], status = '') => {
    const normalizedQuestionIds = Array.isArray(questionIds)
        ? questionIds.map((item) => String(item || '').trim()).filter(Boolean)
        : [];
    if (normalizedQuestionIds.length === 0) {
        throw new Error('Vui lòng chọn ít nhất 1 câu hỏi.');
    }

    const normalizedStatus = String(status || '').trim();
    if (!['active', 'inactive', 'outDate'].includes(normalizedStatus)) {
        throw new Error('Vui lòng chọn trạng thái hợp lệ.');
    }

    const response = await apiFetch('/v1/questions/status/bulk-update', {
        method: 'POST',
        body: JSON.stringify({
            questionIds: normalizedQuestionIds,
            status: normalizedStatus,
            async: true,
        }),
    });

    const payload = await handleResponse(response);
    return resolveQuestionBulkAsyncResponse(payload, 'Đã xử lý cập nhật trạng thái hàng loạt.');
};

export const bulkDeleteMultipleChoiceQuestions = async (questionIds: string[] = [], topicNumber: number | string | null = null) => {
    const normalizedQuestionIds = Array.isArray(questionIds)
        ? questionIds.map((item) => String(item || '').trim()).filter(Boolean)
        : [];
    if (normalizedQuestionIds.length === 0) {
        throw new Error('Vui lòng chọn ít nhất 1 câu hỏi để xóa.');
    }

    const parsedTopicNumber = Number(topicNumber);
    const payload: ApiRecord = {
        questionIds: normalizedQuestionIds,
    };
    if (Number.isInteger(parsedTopicNumber) && parsedTopicNumber >= 1 && parsedTopicNumber <= 14) {
        payload.topicNumber = parsedTopicNumber;
    }

    const response = await apiFetch('/v1/questions/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({
            ...payload,
            async: true,
        }),
    });

    const responsePayload = await handleResponse(response);
    return resolveQuestionBulkAsyncResponse(responsePayload, 'Đã xử lý xóa nhanh câu hỏi hàng loạt.');
};
