import { apiFetch, handleResponse } from './apiClient';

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

export default {
    listApprovalRequests,
    getApprovalRequestById,
    approveApprovalRequest,
    rejectApprovalRequest,
    retryApprovalRequest,
};
