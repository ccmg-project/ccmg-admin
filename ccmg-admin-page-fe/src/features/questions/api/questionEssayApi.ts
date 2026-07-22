import { apiFetch, handleResponse } from 'shared/api/apiClient';
import { getQuestionCategoryParam, mapEssayFromApi } from './questionUtils';
import type { ApiRecord } from './questionUtils';
import { validateApi } from 'shared/api/validate';
import { essayApiListSchema } from './questionSchemas';

export const listEssayQuestions = async (category = '') => {
    try {
        const normalizedCategory = getQuestionCategoryParam(category, '');
        const url = normalizedCategory
            ? `/v1/essays?category=${encodeURIComponent(normalizedCategory)}`
            : '/v1/essays';

        const response = await apiFetch(url);
        const payload = await handleResponse(response);
        const essays = Array.isArray(payload?.data) ? payload.data : [];
        // Validate raw items as a side effect (log-based); the client re-maps via mapEssayFromApi.
        validateApi(essayApiListSchema, essays, 'questions.listEssayQuestions');
        return essays.map((essay: ApiRecord) => mapEssayFromApi(essay, normalizedCategory));
    } catch (error) {
        console.error('Lỗi khi lấy câu hỏi tự luận:', error);
        return [];
    }
};
