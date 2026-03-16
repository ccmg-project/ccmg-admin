import { apiFetch, handleResponse } from './apiClient';

export const getVideoAds = async () => {
    const response = await apiFetch('/api/video-ads');
    return handleResponse(response);
};

export const createVideoAd = async (formData) => {
    const response = await apiFetch('/api/video-ads', {
        method: 'POST',
        body: formData,
    });
    return handleResponse(response);
};

export const updateVideoAd = async (id, formData) => {
    const response = await apiFetch(`/api/video-ads/${id}`, {
        method: 'PUT',
        body: formData,
    });
    return handleResponse(response);
};

export const deleteVideoAd = async (id) => {
    const response = await apiFetch(`/api/video-ads/${id}`, {
        method: 'DELETE',
    });
    return handleResponse(response);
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
