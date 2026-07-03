import {
    apiFetch,
    clearAuthTokens,
    getStoredRefreshToken,
    handleResponse,
    storeAuthTokens,
} from 'shared/api/apiClient';

export const login = async (username: string, password: string) => {
    const response = await apiFetch('/v1/admin/auth/login', {
        method: 'POST',
        // Backend admin-auth nhận field username; giá trị này có thể là username hoặc email.
        body: JSON.stringify({ username, password }),
    });
    const payload = await handleResponse(response);
    storeAuthTokens(payload?.data?.tokens || payload?.tokens);
    return payload;
};

export const logout = async () => {
    const refreshToken = getStoredRefreshToken();
    const response = await apiFetch('/v1/admin/auth/logout', {
        method: 'POST',
        body: refreshToken ? JSON.stringify({ refreshToken }) : undefined,
    });

    try {
        return await handleResponse(response);
    } finally {
        clearAuthTokens();
    }
};

export const getCurrentUser = async () => {
    const response = await apiFetch('/v1/admin/auth/me');
    const payload = await handleResponse(response);
    return payload?.data || payload;
};

export default {
    login,
    logout,
    getCurrentUser,
};
