// API quản lý người dùng
import { apiFetch, handleResponse } from './apiClient';

const BASE_URL = '/api/users';

const GENDER_LABELS = {
    male: 'Nam',
    female: 'Nữ',
    other: 'Khác',
};

const normalizeGender = (value) => {
    const normalizedGender = (value || '').toString().trim().toLowerCase();
    return ['male', 'female', 'other'].includes(normalizedGender) ? normalizedGender : 'other';
};

const normalizeStatus = (status) => (status === 'inactive' ? 'inactive' : 'active');

// Chuẩn hóa dữ liệu user tại một điểm duy nhất để toàn bộ màn hình dùng chung.
export const normalizeUserData = (rawUser = {}) => {
    const gender = normalizeGender(rawUser.gender);
    const status = normalizeStatus(rawUser.status);

    return {
        ...rawUser,
        name: rawUser.name || '',
        email: rawUser.email || '',
        phoneNumber: rawUser.phoneNumber || '',
        gender,
        genderLabel: GENDER_LABELS[gender],
        provider: rawUser.provider || 'email',
        status,
    };
};

// Lấy danh sách người dùng
export const fetchUsers = async (params = {}) => {
    // Loại bỏ param rỗng để query string luôn đúng ngữ nghĩa khi gọi API.
    const sanitizedParams = Object.entries(params).reduce((result, [key, value]) => {
        if (value === undefined || value === null || value === '') return result;
        result[key] = value;
        return result;
    }, {});

    const queryString = new URLSearchParams(sanitizedParams).toString();
    const url = queryString ? `${BASE_URL}?${queryString}` : BASE_URL;

    const response = await apiFetch(url, { method: 'GET' });
    const payload = await handleResponse(response);

    return {
        ...payload,
        data: Array.isArray(payload?.data) ? payload.data.map(normalizeUserData) : [],
    };
};

// Lấy thông tin chi tiết một người dùng
export const getUser = async (id) => {
    const response = await apiFetch(`${BASE_URL}/${id}`, { method: 'GET' });
    const payload = await handleResponse(response);
    return normalizeUserData(payload);
};

// Cập nhật người dùng
export const updateUser = async (id, data) => {
    const response = await apiFetch(`${BASE_URL}/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
    });
    const payload = await handleResponse(response);
    return normalizeUserData(payload);
};

// Xóa người dùng
export const deleteUser = async (id) => {
    const response = await apiFetch(`${BASE_URL}/${id}`, { method: 'DELETE' });
    if (response.status === 204) return true;
    return handleResponse(response);
};

export default {
    fetchUsers,
    getUser,
    updateUser,
    deleteUser,
};
