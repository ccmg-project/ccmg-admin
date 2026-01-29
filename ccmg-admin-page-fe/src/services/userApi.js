// API quản lý người dùng
import { apiFetch, handleResponse } from './apiClient';

const BASE_URL = '/api/users';

// Lấy danh sách người dùng
export const fetchUsers = async (params = {}) => {
    const queryString = new URLSearchParams(params).toString();
    const url = queryString ? `${BASE_URL}?${queryString}` : BASE_URL;

    const response = await apiFetch(url, {
        method: 'GET',
    });
    return handleResponse(response);
};

// Lấy thông tin 1 người dùng
export const getUser = async (id) => {
    const response = await apiFetch(`${BASE_URL}/${id}`, {
        method: 'GET',
    });
    return handleResponse(response);
};

// Cập nhật người dùng
export const updateUser = async (id, data) => {
    const response = await apiFetch(`${BASE_URL}/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
    });
    return handleResponse(response);
};

// Xóa người dùng
export const deleteUser = async (id) => {
    const response = await apiFetch(`${BASE_URL}/${id}`, {
        method: 'DELETE',
    });
    if (response.status === 204) return true;
    return handleResponse(response);
};

export default {
    fetchUsers,
    getUser,
    updateUser,
    deleteUser
};
