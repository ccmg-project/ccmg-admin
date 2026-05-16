// API quản lý tin tức & thông báo
import { apiFetch, handleResponse } from './apiClient';

const BASE_URL = '/api/announcements';
const isApprovalQueuePayload = (payload) => {
    const requestId = payload?.approvalRequest?.requestId || payload?.data?.requestId;
    const status = payload?.approvalRequest?.status || payload?.data?.status;
    return Boolean(requestId && status);
};

// Lấy danh sách thông báo
export const fetchAnnouncements = async (params = {}) => {
    const queryString = new URLSearchParams(params).toString();
    const url = queryString ? `${BASE_URL}?${queryString}` : BASE_URL;

    const response = await apiFetch(url, {
        method: 'GET',
    });
    return handleResponse(response);
};

// Tạo thông báo mới
export const createAnnouncement = async (data) => {
    const response = await apiFetch(BASE_URL, {
        method: 'POST',
        body: JSON.stringify(data),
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

// Cập nhật thông báo
export const updateAnnouncement = async (id, data) => {
    const response = await apiFetch(`${BASE_URL}/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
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

// Lưu thứ tự hiển thị nhiều thông báo trong một request.
export const reorderAnnouncements = async (updates) => {
    const response = await apiFetch(`${BASE_URL}/reorder`, {
        method: 'PUT',
        body: JSON.stringify({ updates }),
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

// Xóa thông báo
export const deleteAnnouncement = async (id) => {
    const response = await apiFetch(`${BASE_URL}/${id}`, {
        method: 'DELETE',
    });
    if (response.status === 204) return true;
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

// Kiểm tra trùng tiêu đề thông báo
export const checkDuplicateAnnouncement = async (title, excludeId = null) => {
    const query = new URLSearchParams({
        title,
        ...(excludeId && { excludeId }),
    });
    const response = await apiFetch(`${BASE_URL}/check-duplicate?${query.toString()}`);
    return handleResponse(response);
};

export default {
    fetchAnnouncements,
    createAnnouncement,
    updateAnnouncement,
    reorderAnnouncements,
    deleteAnnouncement,
    checkDuplicateAnnouncement,
};
