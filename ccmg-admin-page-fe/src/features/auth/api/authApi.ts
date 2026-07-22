import {
    apiFetch,
    clearAuthTokens,
    getStoredRefreshToken,
    handleResponse,
    storeAuthTokens,
} from 'shared/api/apiClient';
import { validateApi } from 'shared/api/validate';
import { adminUserSchema, loginResponseSchema } from 'features/auth/api/authSchemas';

export const login = async (username: string, password: string) => {
    const response = await apiFetch('/v1/admin/auth/login', {
        method: 'POST',
        // Backend admin-auth nhận field username; giá trị này có thể là username hoặc email.
        body: JSON.stringify({ username, password }),
    });
    const payload = await handleResponse(response);
    // Validate the identity payload at the trust boundary (log-based; see shared/api/validate.ts).
    validateApi(loginResponseSchema, payload, 'auth.login');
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
    const user = payload?.data || payload;
    validateApi(adminUserSchema, user, 'auth.getCurrentUser');
    return user;
};

export default {
    login,
    logout,
    getCurrentUser,
};
