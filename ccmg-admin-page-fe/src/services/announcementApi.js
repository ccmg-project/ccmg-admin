// API quản lý tin tức & thông báo
import { apiFetch, handleResponse } from './apiClient';

const BASE_URL = '/api/announcements';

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
    return handleResponse(response);
};

// Cập nhật thông báo
export const updateAnnouncement = async (id, data) => {
    const response = await apiFetch(`${BASE_URL}/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
    });
    return handleResponse(response);
};

// Xóa thông báo
export const deleteAnnouncement = async (id) => {
    const response = await apiFetch(`${BASE_URL}/${id}`, {
        method: 'DELETE',
    });
    if (response.status === 204) return true;
    return handleResponse(response);
};

// Kiểm tra trùng tiêu đề thông báo
export const checkDuplicateAnnouncement = async (title, excludeId = null) => {
    const query = new URLSearchParams({
        title,
        ...(excludeId && { excludeId })
    });
    const response = await apiFetch(`${BASE_URL}/check-duplicate?${query.toString()}`);
    return handleResponse(response);
};

export default {
    fetchAnnouncements,
    createAnnouncement,
    updateAnnouncement,
    deleteAnnouncement,
    checkDuplicateAnnouncement
};
