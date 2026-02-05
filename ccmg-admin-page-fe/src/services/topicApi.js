// API quản lý chủ đề và bài học
import { apiFetch, handleResponse } from './apiClient';

// ========== CHỦ ĐỀ (TOPICS) ==========

export const getTopics = async (courseId) => {
    const response = await apiFetch(`/api/courses/${courseId}/topics`);
    return handleResponse(response);
};

export const getTopic = async (courseId, topicId) => {
    const response = await apiFetch(`/api/courses/${courseId}/topics/${topicId}`);
    return handleResponse(response);
};

export const createTopic = async (courseId, payload) => {
    const response = await apiFetch(`/api/courses/${courseId}/topics`, {
        method: 'POST',
        body: JSON.stringify(payload),
    });
    return handleResponse(response);
};

export const updateTopic = async (courseId, topicId, payload) => {
    const response = await apiFetch(`/api/courses/${courseId}/topics/${topicId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
    });
    return handleResponse(response);
};

export const deleteTopic = async (courseId, topicId) => {
    const response = await apiFetch(`/api/courses/${courseId}/topics/${topicId}`, {
        method: 'DELETE',
    });
    if (response.status === 204) return true;
    return handleResponse(response);
};

export const checkDuplicateTopic = async (courseId, topicName, excludeId = null) => {
    const query = new URLSearchParams({
        name: topicName,
        ...(excludeId && { excludeId })
    });
    const response = await apiFetch(`/api/courses/${courseId}/topics/check-duplicate?${query.toString()}`);
    return handleResponse(response);
};

// ========== BÀI HỌC (LESSONS) ==========

export const getLessons = async (courseId, topicId) => {
    const response = await apiFetch(`/api/courses/${courseId}/topics/${topicId}/lessons`);
    return handleResponse(response);
};

export const getLesson = async (courseId, topicId, lessonId) => {
    const response = await apiFetch(`/api/courses/${courseId}/topics/${topicId}/lessons/${lessonId}`);
    return handleResponse(response);
};

export const createLesson = async (courseId, topicId, payload) => {
    const response = await apiFetch(`/api/courses/${courseId}/topics/${topicId}/lessons`, {
        method: 'POST',
        body: JSON.stringify(payload),
    });
    return handleResponse(response);
};

export const updateLesson = async (courseId, topicId, lessonId, payload) => {
    const response = await apiFetch(`/api/courses/${courseId}/topics/${topicId}/lessons/${lessonId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
    });
    return handleResponse(response);
};

export const deleteLesson = async (courseId, topicId, lessonId) => {
    const response = await apiFetch(`/api/courses/${courseId}/topics/${topicId}/lessons/${lessonId}`, {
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
