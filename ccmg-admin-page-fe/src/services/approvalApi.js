import { apiFetch, handleResponse } from './apiClient';

// Giãn chu kỳ polling để giảm tải request lặp lại khi xử lý job nền kéo dài.
const BATCH_ACTION_POLL_INTERVAL_MS = 3000;
const BATCH_ACTION_POLL_TIMEOUT_MS = 10 * 60 * 1000;

const wait = (ms) => new Promise((resolve) => {
    setTimeout(resolve, ms);
});

const toQueryString = (query = {}) => {
    const params = new URLSearchParams();

    Object.entries(query).forEach(([key, value]) => {
        if (value === undefined || value === null || value === '') return;
        params.set(key, String(value));
    });

    const serialized = params.toString();
    return serialized ? `?${serialized}` : '';
};

export const listApprovalRequests = async (query = {}) => {
    const response = await apiFetch(`/api/approval/change-requests${toQueryString(query)}`);
    const payload = await handleResponse(response);
    return payload?.data || {
        items: [],
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 1,
    };
};

export const getApprovalRequestById = async (requestId) => {
    const response = await apiFetch(`/api/approval/change-requests/${requestId}`);
    const payload = await handleResponse(response);
    return payload?.data || null;
};

export const approveApprovalRequest = async (requestId, reviewNote = '') => {
    const response = await apiFetch(`/api/approval/change-requests/${requestId}/approve`, {
        method: 'POST',
        body: JSON.stringify({ reviewNote }),
    });
    return handleResponse(response);
};

export const rejectApprovalRequest = async (requestId, reviewNote = '') => {
    const response = await apiFetch(`/api/approval/change-requests/${requestId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reviewNote }),
    });
    return handleResponse(response);
};

export const retryApprovalRequest = async (requestId, reviewNote = '') => {
    const response = await apiFetch(`/api/approval/change-requests/${requestId}/retry`, {
        method: 'POST',
        body: JSON.stringify({ reviewNote }),
    });
    return handleResponse(response);
};

export const listApprovalBatches = async (query = {}) => {
    const response = await apiFetch(`/api/approval/import-batches${toQueryString(query)}`);
    const payload = await handleResponse(response);
    return payload?.data || {
        items: [],
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 1,
    };
};

export const getApprovalBatchById = async (batchId) => {
    const response = await apiFetch(`/api/approval/import-batches/${batchId}`);
    const payload = await handleResponse(response);
    return payload?.data || null;
};

const getBatchActionSuccessMessage = (action) => {
    if (action === 'approve-all') return 'Đã xử lý duyệt toàn bộ request trong lô.';
    if (action === 'reject-all') return 'Đã xử lý từ chối toàn bộ request trong lô.';
    if (action === 'approve-selected') return 'Đã xử lý duyệt các request đã chọn trong lô.';
    if (action === 'reject-selected') return 'Đã xử lý từ chối các request đã chọn trong lô.';
    return 'Đã xử lý lô duyệt thành công.';
};

const getRequestApproveAllSuccessMessage = () => 'Đã xử lý duyệt tất cả request theo bộ lọc hiện tại.';

const pollBatchActionJobResult = async ({ batchId, jobId, action, initialPayload }) => {
    const startedAt = Date.now();

    while (Date.now() - startedAt <= BATCH_ACTION_POLL_TIMEOUT_MS) {
        const jobResponse = await apiFetch(`/api/approval/import-batches/${batchId}/action-jobs/${jobId}`);
        const jobPayload = await handleResponse(jobResponse);
        const jobData = jobPayload?.data || jobPayload;
        const status = typeof jobData?.status === 'string' ? jobData.status.trim().toLowerCase() : '';

        if (status === 'completed') {
            return {
                ...initialPayload,
                message: getBatchActionSuccessMessage(action),
                data: jobData?.result || null,
            };
        }

        if (status === 'failed') {
            throw new Error(jobData?.error?.message || 'Xử lý lô duyệt thất bại.');
        }

        await wait(BATCH_ACTION_POLL_INTERVAL_MS);
    }

    throw new Error('Hệ thống đang xử lý lô duyệt nhưng vượt thời gian chờ. Vui lòng kiểm tra lại sau ít phút.');
};

const batchActionPost = async (batchId, action, body = {}) => {
    // Mặc định gọi chế độ async để tránh timeout khi duyệt/từ chối số lượng lớn.
    const requestBody = {
        ...body,
        async: typeof body?.async === 'boolean' ? body.async : true,
    };

    const response = await apiFetch(`/api/approval/import-batches/${batchId}/${action}`, {
        method: 'POST',
        body: JSON.stringify(requestBody),
    });
    const payload = await handleResponse(response);
    const data = payload?.data || payload;
    const mode = typeof data?.mode === 'string' ? data.mode.trim().toLowerCase() : '';
    const jobId = typeof data?.jobId === 'string' ? data.jobId.trim() : '';
    const jobStatus = typeof data?.status === 'string' ? data.status.trim().toLowerCase() : '';
    const hasAsyncJob = Boolean(jobId) && ['pending', 'running', 'completed', 'failed'].includes(jobStatus);

    if (mode !== 'async' && !hasAsyncJob) {
        return payload;
    }

    return pollBatchActionJobResult({
        batchId,
        jobId,
        action,
        initialPayload: payload,
    });
};

const pollRequestApproveAllJobResult = async ({ jobId, initialPayload }) => {
    const startedAt = Date.now();

    while (Date.now() - startedAt <= BATCH_ACTION_POLL_TIMEOUT_MS) {
        const jobResponse = await apiFetch(`/api/approval/change-requests/action-jobs/${jobId}`);
        const jobPayload = await handleResponse(jobResponse);
        const jobData = jobPayload?.data || jobPayload;
        const status = typeof jobData?.status === 'string' ? jobData.status.trim().toLowerCase() : '';

        if (status === 'completed') {
            return {
                ...initialPayload,
                message: getRequestApproveAllSuccessMessage(),
                data: jobData?.result || null,
            };
        }

        if (status === 'failed') {
            throw new Error(jobData?.error?.message || 'Xử lý duyệt tất cả request thất bại.');
        }

        await wait(BATCH_ACTION_POLL_INTERVAL_MS);
    }

    throw new Error('Hệ thống đang xử lý duyệt tất cả request nhưng vượt thời gian chờ. Vui lòng kiểm tra lại sau ít phút.');
};

export const approveAllApprovalRequests = async (payload = {}) => {
    const requestBody = {
        ...payload,
        async: typeof payload?.async === 'boolean' ? payload.async : true,
    };

    const response = await apiFetch('/api/approval/change-requests/approve-all', {
        method: 'POST',
        body: JSON.stringify(requestBody),
    });
    const resultPayload = await handleResponse(response);
    const resultData = resultPayload?.data || resultPayload;
    const mode = typeof resultData?.mode === 'string' ? resultData.mode.trim().toLowerCase() : '';
    const jobId = typeof resultData?.jobId === 'string' ? resultData.jobId.trim() : '';
    const jobStatus = typeof resultData?.status === 'string' ? resultData.status.trim().toLowerCase() : '';
    const hasAsyncJob = Boolean(jobId) && ['pending', 'running', 'completed', 'failed'].includes(jobStatus);

    if (mode !== 'async' && !hasAsyncJob) {
        return resultPayload;
    }

    return pollRequestApproveAllJobResult({
        jobId,
        initialPayload: resultPayload,
    });
};

export const approveAllApprovalBatchRequests = async (batchId, payload = {}) => (
    batchActionPost(batchId, 'approve-all', payload)
);

export const rejectAllApprovalBatchRequests = async (batchId, payload = {}) => (
    batchActionPost(batchId, 'reject-all', payload)
);

export const approveSelectedApprovalBatchRequests = async (batchId, payload = {}) => (
    batchActionPost(batchId, 'approve-selected', payload)
);

export const rejectSelectedApprovalBatchRequests = async (batchId, payload = {}) => (
    batchActionPost(batchId, 'reject-selected', payload)
);

export default {
    listApprovalRequests,
    getApprovalRequestById,
    approveApprovalRequest,
    approveAllApprovalRequests,
    rejectApprovalRequest,
    retryApprovalRequest,
    listApprovalBatches,
    getApprovalBatchById,
    approveAllApprovalBatchRequests,
    rejectAllApprovalBatchRequests,
    approveSelectedApprovalBatchRequests,
    rejectSelectedApprovalBatchRequests,
};
