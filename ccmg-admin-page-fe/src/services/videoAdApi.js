import { apiFetch, handleResponse } from './apiClient';

const isApprovalQueuePayload = (payload) => {
    const requestId = payload?.approvalRequest?.requestId || payload?.data?.requestId;
    const status = payload?.approvalRequest?.status || payload?.data?.status;
    return Boolean(requestId && status);
};

export const getVideoAds = async () => {
    const response = await apiFetch('/api/video-ads');
    return handleResponse(response);
};

export const createVideoAd = async (formData) => {
    const response = await apiFetch('/api/video-ads', {
        method: 'POST',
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

export const updateVideoAd = async (id, formData) => {
    const response = await apiFetch(`/api/video-ads/${id}`, {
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

export const deleteVideoAd = async (id) => {
    const response = await apiFetch(`/api/video-ads/${id}`, {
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

export const checkDuplicateVideoAd = async (title, excludeId = null) => {
    const query = new URLSearchParams({
        title,
        ...(excludeId && { excludeId })
    });
    const response = await apiFetch(`/api/video-ads/check-duplicate?${query.toString()}`);
    return handleResponse(response);
};

export default {
    getVideoAds,
    createVideoAd,
    updateVideoAd,
    deleteVideoAd,
    checkDuplicateVideoAd,
};
