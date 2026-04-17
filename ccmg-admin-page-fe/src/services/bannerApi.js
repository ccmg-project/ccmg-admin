import { apiFetch, handleResponse } from './apiClient';

const isApprovalQueuePayload = (payload) => {
    const requestId = payload?.approvalRequest?.requestId || payload?.data?.requestId;
    const status = payload?.approvalRequest?.status || payload?.data?.status;
    return Boolean(requestId && status);
};

export const getBanners = async () => {
    const response = await apiFetch('/api/banners');
    return handleResponse(response);
};

export const createBanner = async (formData) => {
    const response = await apiFetch('/api/banners', {
        method: 'POST',
        // Khi gửi FormData, fetch sẽ tự động set Content-Type là multipart/form-data kèm boundary
        // KHÔNG set thủ công Content-Type
        body: formData,
    });
    const payload = await handleResponse(response);
    if (isApprovalQueuePayload(payload)) {
        return {
            queued: true,
            message: payload.message || 'Đã gửi request chờ duyệt.',
            request: payload.approvalRequest || payload.data || null,
            data: payload.data || null,
        };
    }
    return payload;
};

export const updateBanner = async (id, formData) => {
    const response = await apiFetch(`/api/banners/${id}`, {
        method: 'PUT',
        body: formData,
    });
    const payload = await handleResponse(response);
    if (isApprovalQueuePayload(payload)) {
        return {
            queued: true,
            message: payload.message || 'Đã gửi request chờ duyệt.',
            request: payload.approvalRequest || payload.data || null,
            data: payload.data || null,
        };
    }
    return payload;
};

export const deleteBanner = async (id) => {
    const response = await apiFetch(`/api/banners/${id}`, {
        method: 'DELETE',
    });
    const payload = await handleResponse(response);
    if (isApprovalQueuePayload(payload)) {
        return {
            queued: true,
            message: payload.message || 'Đã gửi request chờ duyệt.',
            request: payload.approvalRequest || payload.data || null,
            data: payload.data || null,
        };
    }
    return payload;
};

export const checkDuplicateBanner = async (title, excludeId = null) => {
    const query = new URLSearchParams({
        title,
        ...(excludeId && { excludeId })
    });
    const response = await apiFetch(`/api/banners/check-duplicate?${query.toString()}`);
    return handleResponse(response);
};
