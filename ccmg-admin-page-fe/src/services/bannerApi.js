import { apiFetch, handleResponse } from './apiClient';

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
    return handleResponse(response);
};

export const updateBanner = async (id, formData) => {
    const response = await apiFetch(`/api/banners/${id}`, {
        method: 'PUT',
        body: formData,
    });
    return handleResponse(response);
};

export const deleteBanner = async (id) => {
    const response = await apiFetch(`/api/banners/${id}`, {
        method: 'DELETE',
    });
    return handleResponse(response);
};

export const checkDuplicateBanner = async (title, excludeId = null) => {
    const query = new URLSearchParams({
        title,
        ...(excludeId && { excludeId })
    });
    const response = await apiFetch(`/api/banners/check-duplicate?${query.toString()}`);
    return handleResponse(response);
};
