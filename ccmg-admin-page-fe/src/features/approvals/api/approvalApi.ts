import { apiFetch, handleResponse } from 'shared/api/apiClient';
import {
    compactPayload,
    toQueryString,
    wait,
    type PlainPayload,
    type QueryParams,
} from 'shared/api/apiHelpers';
import { validateApi } from 'shared/api/validate';
import {
    approvalBatchDetailSchema,
    approvalBatchPaginatedSchema,
    approvalRequestItemSchema,
    approvalRequestPaginatedSchema,
} from './approvalSchemas';
import type {
    ApprovalBatchDetail,
    ApprovalBatchItem,
    ApprovalPaginatedData,
    ApprovalRequestItem,
} from '../types';

const BATCH_ACTION_POLL_INTERVAL_MS = 3000;
const BATCH_ACTION_POLL_TIMEOUT_MS = 10 * 60 * 1000;

type ApprovalBulkFilterPayload = {
    status?: string;
    module?: string;
    operation?: string;
    search?: string;
    batchId?: string;
};

type ApprovalRequestBulkActionPayload = {
    mode?: string;
    reviewNote?: string;
    filter?: ApprovalBulkFilterPayload;
};

type ApprovalBatchActionPayload = {
    mode?: string;
    reviewNote?: string;
    requestIds?: string[];
};

type PollBatchActionJobInput = {
    batchId: string;
    jobId: string;
    action: string;
    initialPayload: PlainPayload;
};

type PollRequestApproveAllJobInput = {
    jobId: string;
    initialPayload: PlainPayload;
};

type RequestApproveAllJobResult = {
    success?: number;
    failed?: number;
    skipped?: number;
    totalCandidates?: number;
    results?: Array<{
        status?: string;
        message?: string;
    }>;
};

// Các trạng thái job nền hợp lệ từ backend, bao gồm queued ngay sau khi vừa tạo job.
const isAsyncJobStatus = (status: string) => (
    ['queued', 'pending', 'running', 'completed', 'failed'].includes(status)
);

// Chuẩn hóa dữ liệu phân trang để màn hình duyệt luôn nhận cấu trúc mặc định.
const normalizePaginatedData = <T>(payload: { data?: ApprovalPaginatedData<T> } | null | undefined): ApprovalPaginatedData<T> => payload?.data || {
    items: [],
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
};

// Tạo body đúng ApprovalBulkActionDto: thông tin lọc nằm trong field filter.
const buildRequestBulkActionBody = (payload: ApprovalRequestBulkActionPayload = {}) => {
    const filter = compactPayload({
        status: payload.filter?.status,
        module: payload.filter?.module,
        operation: payload.filter?.operation,
        search: payload.filter?.search,
        batchId: payload.filter?.batchId,
    });

    return compactPayload({
        mode: payload.mode,
        reviewNote: payload.reviewNote,
        ...(Object.keys(filter).length > 0 ? { filter } : {}),
    });
};

// Tạo body đúng ApprovalBatchActionDto và ApprovalBatchSelectedActionDto cho thao tác theo lô.
const buildBatchActionBody = (payload: ApprovalBatchActionPayload = {}) => {
    const requestIds = Array.isArray(payload.requestIds)
        ? payload.requestIds.filter((requestId) => typeof requestId === 'string' && requestId.trim())
        : undefined;

    return compactPayload({
        mode: payload.mode,
        reviewNote: payload.reviewNote,
        ...(requestIds?.length ? { requestIds } : {}),
    });
};

export const listApprovalRequests = async (query: QueryParams = {}): Promise<ApprovalPaginatedData<ApprovalRequestItem>> => {
    const response = await apiFetch(`/v1/approval/requests${toQueryString(query)}`);
    const payload = await handleResponse(response);
    const data = normalizePaginatedData<ApprovalRequestItem>(payload as { data?: ApprovalPaginatedData<ApprovalRequestItem> });
    // Validate as a side effect (log-based); the normalized data is returned unchanged.
    validateApi(approvalRequestPaginatedSchema, data, 'approvals.listApprovalRequests');
    return data;
};

export const getApprovalRequestById = async (requestId: string): Promise<ApprovalRequestItem | null> => {
    const response = await apiFetch(`/v1/approval/requests/${requestId}`);
    const payload = await handleResponse(response);
    const data = payload?.data || null;
    validateApi(approvalRequestItemSchema, data ?? {}, 'approvals.getApprovalRequestById');
    return data;
};

export const approveApprovalRequest = async (requestId: string, reviewNote = '') => {
    const response = await apiFetch(`/v1/approval/requests/${requestId}/approve`, {
        method: 'POST',
        body: JSON.stringify({ reviewNote }),
    });
    return handleResponse(response);
};

export const rejectApprovalRequest = async (requestId: string, reviewNote = '') => {
    const response = await apiFetch(`/v1/approval/requests/${requestId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reviewNote }),
    });
    return handleResponse(response);
};

export const retryApprovalRequest = async (requestId: string, reviewNote = '') => {
    const response = await apiFetch(`/v1/approval/requests/${requestId}/retry`, {
        method: 'POST',
        body: JSON.stringify({ reviewNote }),
    });
    return handleResponse(response);
};

export const listApprovalBatches = async (query: QueryParams = {}): Promise<ApprovalPaginatedData<ApprovalBatchItem>> => {
    const response = await apiFetch(`/v1/approval/import-batches${toQueryString(query)}`);
    const payload = await handleResponse(response);
    const data = normalizePaginatedData<ApprovalBatchItem>(payload as { data?: ApprovalPaginatedData<ApprovalBatchItem> });
    validateApi(approvalBatchPaginatedSchema, data, 'approvals.listApprovalBatches');
    return data;
};

export const getApprovalBatchById = async (batchId: string): Promise<ApprovalBatchDetail | null> => {
    const response = await apiFetch(`/v1/approval/import-batches/${batchId}`);
    const payload = await handleResponse(response);
    const data = payload?.data || null;
    validateApi(approvalBatchDetailSchema, data ?? {}, 'approvals.getApprovalBatchById');
    return data;
};

// Sinh thông báo thành công theo loại thao tác để UI hiển thị nhất quán.
const getBatchActionSuccessMessage = (action: string) => {
    if (action === 'approve-all') return 'Đã xử lý duyệt toàn bộ request trong lô.';
    if (action === 'reject-all') return 'Đã xử lý từ chối toàn bộ request trong lô.';
    if (action === 'approve-selected') return 'Đã xử lý duyệt các request đã chọn trong lô.';
    if (action === 'reject-selected') return 'Đã xử lý từ chối các request đã chọn trong lô.';
    return 'Đã xử lý lô duyệt thành công.';
};

const getRequestApproveAllSuccessMessage = () => (
    'Đã xử lý duyệt tất cả request theo bộ lọc hiện tại.'
);

// Tạo thông báo theo kết quả thật của job để không báo thành công khi còn request lỗi hoặc bị bỏ qua.
const buildRequestApproveAllJobSummary = (result: RequestApproveAllJobResult = {}) => {
    const success = Number(result?.success || 0);
    const failed = Number(result?.failed || 0);
    const skipped = Number(result?.skipped || 0);
    const total = Number(result?.totalCandidates || success + failed + skipped);
    const firstProblem = Array.isArray(result?.results)
        ? result.results.find((item) => item?.status === 'failed' || item?.status === 'skipped')
        : null;
    const problemMessage = firstProblem?.message ? ` Lý do đầu tiên: ${firstProblem.message}` : '';
    const message = `Đã duyệt ${success}/${total} request. Thất bại ${failed}, bỏ qua ${skipped}.${problemMessage}`;
    const severity = failed > 0 || skipped > 0
        ? (success > 0 ? 'warning' : 'error')
        : 'success';

    return { message, severity };
};

// Poll trạng thái job xử lý theo lô vì backend trả ACCEPTED khi tác vụ chạy nền.
const pollBatchActionJobResult = async ({
    batchId,
    jobId,
    action,
    initialPayload,
}: PollBatchActionJobInput) => {
    const startedAt = Date.now();

    while (Date.now() - startedAt <= BATCH_ACTION_POLL_TIMEOUT_MS) {
        const jobResponse = await apiFetch(`/v1/approval/import-batches/${batchId}/action-jobs/${jobId}`);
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

    throw new Error('Hệ thống đang xử lý lô duyệt nhưng đã vượt thời gian chờ.');
};

const batchActionPost = async (batchId: string, action: string, body: ApprovalBatchActionPayload = {}) => {
    // Chỉ gửi các field thuộc DTO thao tác theo lô để backend validation không chặn request.
    const requestBody = buildBatchActionBody(body);

    const response = await apiFetch(`/v1/approval/import-batches/${batchId}/${action}`, {
        method: 'POST',
        body: JSON.stringify(requestBody),
    });
    const payload = await handleResponse(response);
    const data = payload?.data || payload;
    const mode = typeof data?.mode === 'string' ? data.mode.trim().toLowerCase() : '';
    const jobId = typeof data?.jobId === 'string' ? data.jobId.trim() : '';
    const jobStatus = typeof data?.status === 'string' ? data.status.trim().toLowerCase() : '';
    const hasAsyncJob = Boolean(jobId) && isAsyncJobStatus(jobStatus);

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

// Poll job duyệt tất cả request theo filter vì thao tác này có thể xử lý nhiều bản ghi.
const pollRequestApproveAllJobResult = async ({
    jobId,
    initialPayload,
}: PollRequestApproveAllJobInput) => {
    const startedAt = Date.now();

    while (Date.now() - startedAt <= BATCH_ACTION_POLL_TIMEOUT_MS) {
        const jobResponse = await apiFetch(`/v1/approval/requests/action-jobs/${jobId}`);
        const jobPayload = await handleResponse(jobResponse);
        const jobData = jobPayload?.data || jobPayload;
        const status = typeof jobData?.status === 'string' ? jobData.status.trim().toLowerCase() : '';

        if (status === 'completed') {
            const result = jobData?.result || null;
            const summary = buildRequestApproveAllJobSummary(result);
            return {
                ...initialPayload,
                message: result ? summary.message : getRequestApproveAllSuccessMessage(),
                severity: result ? summary.severity : 'success',
                data: result,
            };
        }

        if (status === 'failed') {
            throw new Error(jobData?.error?.message || 'Xử lý duyệt tất cả request thất bại.');
        }

        await wait(BATCH_ACTION_POLL_INTERVAL_MS);
    }

    throw new Error('Hệ thống đang xử lý duyệt tất cả request nhưng đã vượt thời gian chờ.');
};

export const approveAllApprovalRequests = async (payload: ApprovalRequestBulkActionPayload = {}) => {
    // Backend mới nhận bộ lọc trong field filter, không nhận status/module/search ở cấp cao nhất.
    const requestBody = buildRequestBulkActionBody(payload);

    const response = await apiFetch('/v1/approval/requests/approve-all', {
        method: 'POST',
        body: JSON.stringify(requestBody),
    });
    const resultPayload = await handleResponse(response);
    const resultData = resultPayload?.data || resultPayload;
    const mode = typeof resultData?.mode === 'string' ? resultData.mode.trim().toLowerCase() : '';
    const jobId = typeof resultData?.jobId === 'string' ? resultData.jobId.trim() : '';
    const jobStatus = typeof resultData?.status === 'string' ? resultData.status.trim().toLowerCase() : '';
    const hasAsyncJob = Boolean(jobId) && isAsyncJobStatus(jobStatus);

    if (mode !== 'async' && !hasAsyncJob) {
        return resultPayload;
    }

    return pollRequestApproveAllJobResult({
        jobId,
        initialPayload: resultPayload,
    });
};

export const approveAllApprovalBatchRequests = async (batchId: string, payload: ApprovalBatchActionPayload = {}) => (
    batchActionPost(batchId, 'approve-all', payload)
);

export const rejectAllApprovalBatchRequests = async (batchId: string, payload: ApprovalBatchActionPayload = {}) => (
    batchActionPost(batchId, 'reject-all', payload)
);

export const approveSelectedApprovalBatchRequests = async (
    batchId: string,
    payload: ApprovalBatchActionPayload = {},
) => (
    batchActionPost(batchId, 'approve-selected', payload)
);

export const rejectSelectedApprovalBatchRequests = async (
    batchId: string,
    payload: ApprovalBatchActionPayload = {},
) => (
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
