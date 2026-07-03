import { apiFetch, handleResponse } from 'shared/api/apiClient';

const BULK_ACTION_POLL_INTERVAL_MS = 1500;
const BULK_ACTION_POLL_TIMEOUT_MS = 10 * 60 * 1000;

type ApiRecord = Record<string, any>;

const wait = (ms) => new Promise((resolve) => {
    setTimeout(resolve, ms);
});

const normalizeExam = (item: ApiRecord = {}, fallbackCategory = 'CO_SO') => ({
    ...item,
    id: item.id || item._id,
    type: 'multiple-choice',
    category: item.category || fallbackCategory,
    status: String(item?.status || 'active').trim() || 'active',
});

const normalizeExamQuestions = (questions: ApiRecord[] = []) => (
    Array.isArray(questions)
        ? questions
            .map((question, index) => {
                const questionId = String(question?.questionId || question?.id || '').trim();
                if (!questionId) return null;
                return {
                    questionId,
                    order: Number.isFinite(Number(question?.order)) ? Number(question.order) : index + 1,
                };
            })
            .filter(Boolean)
        : []
);

const buildExamPayload = (payload: ApiRecord = {}) => {
    const data: Record<string, any> = {
        name: payload.name,
        time: payload.time !== undefined ? Number(payload.time) : Number(payload.durationMinutes),
        questions: normalizeExamQuestions(payload.questions),
    };

    // Chỉ đính kèm status nếu có giá trị để tránh đè mặc định của BE
    if (payload.status) {
        data.status = payload.status;
    }

    return data;
};

const ensureMultipleChoiceExam = (type = 'multiple-choice') => {
    if (type === 'essay') {
        throw new Error('BE hiện tại chưa có API quản lý bộ đề tự luận.');
    }
};

const unwrapData = (payload) => payload?.data ?? payload;

export const createExam = async (payload) => {
    ensureMultipleChoiceExam(payload?.type);

    const category = payload?.category || 'CO_SO';
    const response = await apiFetch(`/v1/categories/${encodeURIComponent(category)}/exams`, {
        method: 'POST',
        body: JSON.stringify(buildExamPayload(payload)),
    });

    return handleResponse(response);
};

export const updateExam = async (payload) => {
    ensureMultipleChoiceExam(payload?.type);

    const id = String(payload?.id || '').trim();
    if (!id) throw new Error('Thiếu ID bộ đề');

    const category = payload?.category || 'CO_SO';
    const response = await apiFetch(`/v1/categories/${encodeURIComponent(category)}/exams/${id}`, {
        method: 'PUT',
        body: JSON.stringify(buildExamPayload(payload)),
    });

    return handleResponse(response);
};

export const listExamsByCategory = async ({
    category = '',
    type = 'multiple-choice',
}: { category?: string; type?: string } = {}) => {
    if (type === 'essay') return [];

    if (category) {
        // Sử dụng endpoint Admin để lấy dữ liệu realtime (bỏ qua CacheInterceptor của BE)
        const response = await apiFetch(`/v1/categories/${encodeURIComponent(category)}/exams`);
        const payload = await handleResponse(response);
        const exams = Array.isArray(payload?.data) ? payload.data : [];
        return exams.map((exam) => normalizeExam(exam, category));
    }

    // Fallback cho trường hợp không có category cụ thể
    const query = new URLSearchParams({ limit: '100' }).toString();
    const response = await apiFetch(`/v1/exams?${query}`);
    const payload = await handleResponse(response);
    const exams = Array.isArray(payload?.data) ? payload.data : [];

    return exams.map((exam) => normalizeExam(exam, category || 'CO_SO'));
};

export const getAllExams = async () => {
    try {
        const [coSoExams, chuyenMonExams] = await Promise.all([
            listExamsByCategory({ category: 'CO_SO' }),
            listExamsByCategory({ category: 'CHUYEN_MON' }),
        ]);

        return [...coSoExams, ...chuyenMonExams]
            // Sắp xếp theo timestamp để TypeScript và runtime đều xử lý như số nguyên.
            .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    } catch (error) {
        console.error('Lỗi khi lấy bộ đề:', error);
        return [];
    }
};

export const getExamById = async (id, categoryHint = 'CO_SO', typeHint = 'multiple-choice') => {
    ensureMultipleChoiceExam(typeHint);

    const response = await apiFetch(`/v1/exams/${id}`);
    const payload = await handleResponse(response);
    return normalizeExam(unwrapData(payload), categoryHint);
};

export const deleteExam = async (payload) => {
    const id = typeof payload === 'object' ? payload.id : payload;
    const type = typeof payload === 'object' ? payload.type : 'multiple-choice';
    const category = typeof payload === 'object' ? payload.category : 'CO_SO';
    ensureMultipleChoiceExam(type);

    if (!id) throw new Error('Thiếu ID bộ đề');

    const response = await apiFetch(`/v1/categories/${encodeURIComponent(category)}/exams/${id}`, { method: 'DELETE' });
    return handleResponse(response);
};

export const checkDuplicateName = async (name, category, type = 'multiple-choice', excludeId = null) => {
    if (!name || type === 'essay') return { exists: false };

    const query = new URLSearchParams({
        name,
        contextId: category || 'CO_SO',
        ...(excludeId && { excludeId }),
    });
    const response = await apiFetch(`/v1/exams/check-duplicate?${query.toString()}`);
    const payload = await handleResponse(response);
    return unwrapData(payload);
};

export const randomMultipleChoiceQuestions = async (category = 'CO_SO') => {
    const response = await apiFetch(`/v1/categories/${encodeURIComponent(category)}/exams/random-questions`);
    const payload = await handleResponse(response);
    return unwrapData(payload);
};

const resolveExamBulkAsyncResponse = async (payload, fallbackSuccessMessage) => {
    const data = unwrapData(payload);
    const mode = typeof data?.mode === 'string' ? data.mode.trim().toLowerCase() : '';
    const jobId = typeof data?.jobId === 'string' ? data.jobId.trim() : '';

    if (mode !== 'async' || !jobId) {
        return payload;
    }

    const startedAt = Date.now();
    while (Date.now() - startedAt <= BULK_ACTION_POLL_TIMEOUT_MS) {
        const jobResponse = await apiFetch(`/v1/exams/bulk-actions/jobs/${jobId}`);
        const jobPayload = await handleResponse(jobResponse);
        const jobData = unwrapData(jobPayload);
        const status = typeof jobData?.status === 'string' ? jobData.status.trim().toLowerCase() : '';

        if (status === 'completed') {
            return {
                ...payload,
                message: fallbackSuccessMessage || payload?.message,
                data: jobData?.result || null,
            };
        }

        if (status === 'failed') {
            throw new Error(jobData?.error?.message || 'Xử lý bulk bộ đề thất bại.');
        }

        await wait(BULK_ACTION_POLL_INTERVAL_MS);
    }

    throw new Error('Hệ thống đang xử lý bulk bộ đề nhưng vượt thời gian chờ.');
};

export const bulkUpdateExamStatus = async (examIds = [], status = '') => {
    const normalizedExamIds = Array.isArray(examIds)
        ? examIds.map((item) => String(item || '').trim()).filter(Boolean)
        : [];
    if (normalizedExamIds.length === 0) {
        throw new Error('Vui lòng chọn ít nhất 1 bộ đề.');
    }

    const response = await apiFetch('/v1/exams/status/bulk-update', {
        method: 'POST',
        body: JSON.stringify({
            examIds: normalizedExamIds,
            status,
            async: true,
        }),
    });
    const payload = await handleResponse(response);
    return resolveExamBulkAsyncResponse(payload, 'Đã xử lý cập nhật trạng thái bộ đề hàng loạt.');
};

export default {
    createExam,
    getAllExams,
    getExamById,
    updateExam,
    deleteExam,
    checkDuplicateName,
    randomMultipleChoiceQuestions,
    listExamsByCategory,
    bulkUpdateExamStatus,
};
