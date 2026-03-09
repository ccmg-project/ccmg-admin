// API quản lý chủ đề và bài học
import { apiFetch, handleResponse } from './apiClient';

// ========== CHỦ ĐỀ (TOPICS) ==========

export const getTopics = async (category) => {
    const resolvedCategory = category;
    const response = await apiFetch(`/api/categories/${resolvedCategory}/topics`);
    return handleResponse(response);
};

export const getTopic = async (category, topicId) => {
    const resolvedCategory = category;
    const response = await apiFetch(`/api/categories/${resolvedCategory}/topics/${topicId}`);
    return handleResponse(response);
};

export const createTopic = async (category, payload) => {
    const resolvedCategory = category;
    const response = await apiFetch(`/api/categories/${resolvedCategory}/topics`, {
        method: 'POST',
        body: JSON.stringify(payload),
    });
    return handleResponse(response);
};

export const updateTopic = async (category, topicId, payload) => {
    const resolvedCategory = category;
    const response = await apiFetch(`/api/categories/${resolvedCategory}/topics/${topicId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
    });
    return handleResponse(response);
};

export const deleteTopic = async (category, topicId) => {
    const resolvedCategory = category;
    const response = await apiFetch(`/api/categories/${resolvedCategory}/topics/${topicId}`, {
        method: 'DELETE',
    });
    if (response.status === 204) return true;
    return handleResponse(response);
};

export const checkDuplicateTopic = async (category, topicName, excludeId = null) => {
    const resolvedCategory = category;
    const query = new URLSearchParams({
        name: topicName,
        ...(excludeId && { excludeId })
    });
    const response = await apiFetch(`/api/categories/${resolvedCategory}/topics/check-duplicate?${query.toString()}`);
    return handleResponse(response);
};

// ========== BÀI HỌC (LESSONS) ==========

export const getLessons = async (category, topicId) => {
    const resolvedCategory = category;
    const response = await apiFetch(`/api/categories/${resolvedCategory}/topics/${topicId}/lessons`);
    return handleResponse(response);
};

export const getLesson = async (category, topicId, lessonId) => {
    const resolvedCategory = category;
    const response = await apiFetch(`/api/categories/${resolvedCategory}/topics/${topicId}/lessons/${lessonId}`);
    return handleResponse(response);
};

export const createLesson = async (category, topicId, payload) => {
    const resolvedCategory = category;
    const response = await apiFetch(`/api/categories/${resolvedCategory}/topics/${topicId}/lessons`, {
        method: 'POST',
        body: JSON.stringify(payload),
    });
    return handleResponse(response);
};

export const updateLesson = async (category, topicId, lessonId, payload) => {
    const resolvedCategory = category;
    const response = await apiFetch(`/api/categories/${resolvedCategory}/topics/${topicId}/lessons/${lessonId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
    });
    return handleResponse(response);
};

export const deleteLesson = async (category, topicId, lessonId) => {
    const resolvedCategory = category;
    const response = await apiFetch(`/api/categories/${resolvedCategory}/topics/${topicId}/lessons/${lessonId}`, {
        method: 'DELETE',
    });
    if (response.status === 204) return true;
    return handleResponse(response);
};

export default {
    getTopics,
    getTopic,
    createTopic,
    updateTopic,
    deleteTopic,
    getLessons,
    getLesson,
    createLesson,
    updateLesson,
    deleteLesson,
    checkDuplicateTopic,
};
