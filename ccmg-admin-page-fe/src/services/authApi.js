// API xác thực - đăng nhập, đăng xuất
import { apiFetch, handleResponse } from './apiClient';

export const login = async (username, password) => {
    const response = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
    });
    return handleResponse(response);
};

export const logout = async () => {
    const response = await apiFetch('/api/auth/logout', {
        method: 'POST',
    });
    return handleResponse(response);
};

export const getCurrentUser = async () => {
    const response = await apiFetch('/api/auth/me');
    return handleResponse(response);
};

export default {
    login,
    logout,
    getCurrentUser,
};
