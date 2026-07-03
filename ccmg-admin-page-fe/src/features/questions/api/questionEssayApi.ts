import { apiFetch, handleResponse } from 'shared/api/apiClient';
import { getQuestionCategoryParam, mapEssayFromApi } from './questionUtils';

export const listEssayQuestions = async (category = '') => {
    try {
        const normalizedCategory = getQuestionCategoryParam(category, '');
        const url = normalizedCategory
            ? `/v1/essays?category=${encodeURIComponent(normalizedCategory)}`
            : '/v1/essays';

        const response = await apiFetch(url);
        const payload = await handleResponse(response);
        const essays = Array.isArray(payload?.data) ? payload.data : [];
        return essays.map((essay) => mapEssayFromApi(essay, normalizedCategory));
    } catch (error) {
        console.error('Lỗi khi lấy câu hỏi tự luận:', error);
        return [];
    }
};
