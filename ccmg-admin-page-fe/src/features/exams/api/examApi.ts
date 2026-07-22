import { apiFetch, handleResponse } from 'shared/api/apiClient';
import { validateApi } from 'shared/api/validate';
import { examApiItemSchema, examApiListSchema } from './examSchemas';
import type {
    DuplicateNameResult,
    ExamBulkStatusResponse,
    ExamItem,
    ExamMutationResponse,
    ExamQuestionItem,
    ExamRecord,
    ExamSavePayload,
    RandomQuestionResult,
} from '../types';
import type { ExamStatus } from '../constants';

const BULK_ACTION_POLL_INTERVAL_MS = 1500;
const BULK_ACTION_POLL_TIMEOUT_MS = 10 * 60 * 1000;

type ApiRecord = ExamRecord;

type NormalizedExamQuestionPayload = {
    questionId: string;
    order: number;
};

type ExamPayloadBody = {
    name: unknown;
    time: number;
    questions: NormalizedExamQuestionPayload[];
    status?: unknown;
};

const isRecord = (value: unknown): value is ApiRecord => (
    Boolean(value) && typeof value === 'object' && !Array.isArray(value)
);

const resolveExamStatus = (value: unknown): ExamStatus => {
    const status = String(value || 'active').trim() as ExamStatus;
    return ['active', 'inactive', 'outDate'].includes(status) ? status : 'active';
};

const wait = (ms: number) => new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
});

const normalizeExam = (item: ApiRecord = {}, fallbackCategory = 'CO_SO'): ExamItem => ({
    ...item,
    id: String(item.id || item._id || ''),
    name: String(item.name || ''),
    type: 'multiple-choice',
    category: String(item.category || fallbackCategory),
    status: resolveExamStatus(item?.status),
});

const normalizeExamQuestions = (questions: ExamQuestionItem[] = []): NormalizedExamQuestionPayload[] => {
    if (!Array.isArray(questions)) return [];

    return questions
        .map((question, index) => {
            const questionId = String(question?.questionId || question?.id || '').trim();
            if (!questionId) return null;
            return {
                questionId,
                order: Number.isFinite(Number(question?.order)) ? Number(question.order) : index + 1,
            };
        })
        .filter((item): item is NormalizedExamQuestionPayload => Boolean(item));
};

const buildExamPayload = (payload: ExamSavePayload = {}): ExamPayloadBody => {
    const data: ExamPayloadBody = {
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

const unwrapData = <T>(payload: unknown): T => {
    if (isRecord(payload) && 'data' in payload) {
        return payload.data as T;
    }
    return payload as T;
};

export const createExam = async (payload: ExamSavePayload): Promise<ExamMutationResponse> => {
    ensureMultipleChoiceExam(payload?.type);

    const category = payload?.category || 'CO_SO';
    const response = await apiFetch(`/v1/categories/${encodeURIComponent(category)}/exams`, {
        method: 'POST',
        body: JSON.stringify(buildExamPayload(payload)),
    });

    return handleResponse(response) as Promise<ExamMutationResponse>;
};

export const updateExam = async (payload: ExamSavePayload): Promise<ExamMutationResponse> => {
    ensureMultipleChoiceExam(payload?.type);

    const id = String(payload?.id || '').trim();
    if (!id) throw new Error('Thiếu ID bộ đề');

    const category = payload?.category || 'CO_SO';
    const response = await apiFetch(`/v1/categories/${encodeURIComponent(category)}/exams/${id}`, {
        method: 'PUT',
        body: JSON.stringify(buildExamPayload(payload)),
    });

    return handleResponse(response) as Promise<ExamMutationResponse>;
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
        const exams = Array.isArray(payload?.data) ? (payload.data as unknown[]).filter(isRecord) : [];
        // Validate raw items as a side effect (log-based); the client normalizes via normalizeExam.
        validateApi(examApiListSchema, exams, 'exams.listExamsByCategory');
        return exams.map((exam) => normalizeExam(exam, category));
    }

    // Fallback cho trường hợp không có category cụ thể
    const query = new URLSearchParams({ limit: '100' }).toString();
    const response = await apiFetch(`/v1/exams?${query}`);
    const payload = await handleResponse(response);
    const exams = Array.isArray(payload?.data) ? (payload.data as unknown[]).filter(isRecord) : [];

    validateApi(examApiListSchema, exams, 'exams.listExamsByCategory');
    return exams.map((exam) => normalizeExam(exam, category || 'CO_SO'));
};

export const getAllExams = async (): Promise<ExamItem[]> => {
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

export const getExamById = async (id: string, categoryHint = 'CO_SO', typeHint = 'multiple-choice'): Promise<ExamItem> => {
    ensureMultipleChoiceExam(typeHint);

    const response = await apiFetch(`/v1/exams/${id}`);
    const payload = await handleResponse(response);
    const raw = unwrapData<ApiRecord>(payload);
    validateApi(examApiItemSchema, raw ?? {}, 'exams.getExamById');
    return normalizeExam(raw, categoryHint);
};

export const deleteExam = async (payload: ExamSavePayload | string): Promise<ExamMutationResponse> => {
    const id = typeof payload === 'object' ? payload.id : payload;
    const type = typeof payload === 'object' ? payload.type : 'multiple-choice';
    const category = typeof payload === 'object' ? String(payload.category || 'CO_SO') : 'CO_SO';
    ensureMultipleChoiceExam(type);

    if (!id) throw new Error('Thiếu ID bộ đề');

    const response = await apiFetch(`/v1/categories/${encodeURIComponent(category)}/exams/${id}`, { method: 'DELETE' });
    return handleResponse(response) as Promise<ExamMutationResponse>;
};

export const checkDuplicateName = async (name: string, category: string, type = 'multiple-choice', excludeId: string | null | undefined = null): Promise<DuplicateNameResult> => {
    if (!name || type === 'essay') return { exists: false };

    const query = new URLSearchParams({
        name,
        contextId: category || 'CO_SO',
        ...(excludeId ? { excludeId } : {}),
    });
    const response = await apiFetch(`/v1/exams/check-duplicate?${query.toString()}`);
    const payload = await handleResponse(response);
    return unwrapData<DuplicateNameResult>(payload);
};

export const randomMultipleChoiceQuestions = async (category = 'CO_SO'): Promise<RandomQuestionResult> => {
    const response = await apiFetch(`/v1/categories/${encodeURIComponent(category)}/exams/random-questions`);
    const payload = await handleResponse(response);
    return unwrapData<RandomQuestionResult>(payload);
};

const resolveExamBulkAsyncResponse = async (payload: ExamBulkStatusResponse, fallbackSuccessMessage: string): Promise<ExamBulkStatusResponse> => {
    const data = unwrapData<ApiRecord>(payload);
    const mode = typeof data?.mode === 'string' ? data.mode.trim().toLowerCase() : '';
    const jobId = typeof data?.jobId === 'string' ? data.jobId.trim() : '';

    if (mode !== 'async' || !jobId) {
        return payload;
    }

    const startedAt = Date.now();
    while (Date.now() - startedAt <= BULK_ACTION_POLL_TIMEOUT_MS) {
        const jobResponse = await apiFetch(`/v1/exams/bulk-actions/jobs/${jobId}`);
        const jobPayload = await handleResponse(jobResponse);
        const jobData = unwrapData<ApiRecord>(jobPayload);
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

export const bulkUpdateExamStatus = async (examIds: string[] = [], status = '') => {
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
    return resolveExamBulkAsyncResponse(payload as ExamBulkStatusResponse, 'Đã xử lý cập nhật trạng thái bộ đề hàng loạt.');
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
