// API quản lý bộ đề thi
import { apiFetch, handleResponse } from './apiClient';

const isApprovalQueuePayload = (payload) => {
    const requestId = payload?.approvalRequest?.requestId || payload?.data?.requestId;
    const status = payload?.approvalRequest?.status || payload?.data?.status;
    return Boolean(requestId && status);
};

const normalizeExamMutationResponse = (payload, fallbackMessage) => {
    if (!isApprovalQueuePayload(payload)) {
        return payload;
    }

    return {
        queued: true,
        message: payload?.message || fallbackMessage,
        request: payload?.approvalRequest || payload?.data || null,
        data: payload?.data || null,
    };
};

const BULK_ACTION_POLL_INTERVAL_MS = 1500;
const BULK_ACTION_POLL_TIMEOUT_MS = 10 * 60 * 1000;

const wait = (ms) => new Promise((resolve) => {
    setTimeout(resolve, ms);
});

// Polling trạng thái job bulk async cho module exam để tránh timeout request lớn.
const resolveExamBulkAsyncResponse = async (payload, fallbackSuccessMessage) => {
    const data = payload?.data || payload;
    const mode = typeof data?.mode === 'string' ? data.mode.trim().toLowerCase() : '';
    const jobId = typeof data?.jobId === 'string' ? data.jobId.trim() : '';

    // Tương thích ngược: backend cũ hoặc nhánh sync trả kết quả trực tiếp.
    if (mode !== 'async' || !jobId) {
        return payload;
    }

    const startedAt = Date.now();
    while (Date.now() - startedAt <= BULK_ACTION_POLL_TIMEOUT_MS) {
        const jobResponse = await apiFetch(`/api/exams/bulk-actions/jobs/${jobId}`);
        const jobPayload = await handleResponse(jobResponse);
        const jobData = jobPayload?.data || jobPayload;
        const status = typeof jobData?.status === 'string' ? jobData.status.trim().toLowerCase() : '';

        if (status === 'completed') {
            return {
                ...payload,
                message: fallbackSuccessMessage || payload?.message || 'Xử lý bulk bộ đề thành công.',
                data: jobData?.result || null,
            };
        }

        if (status === 'failed') {
            throw new Error(jobData?.error?.message || 'Xử lý bulk bộ đề thất bại.');
        }

        await wait(BULK_ACTION_POLL_INTERVAL_MS);
    }

    throw new Error('Hệ thống đang xử lý dữ liệu nhưng vượt thời gian chờ. Vui lòng kiểm tra lại sau ít phút.');
};

// Tạo bộ đề mới
export const createExam = async (payload) => {
    const { category, name, time, durationMinutes, questions, type = 'multiple-choice' } = payload;
    const finalTime = time !== undefined ? time : durationMinutes;

    const body = {
        name,
        time: finalTime,
        questions,
        category,
        status: payload.status,
    };

    let response;

    if (type === 'essay') {
        response = await apiFetch('/api/essay-exams', {
            method: 'POST',
            body: JSON.stringify(body)
        });
    } else {
        const resolvedCategory = category;
        response = await apiFetch(`/api/categories/${resolvedCategory}/exams`, {
            method: 'POST',
            body: JSON.stringify(body)
        });
    }

    const data = await handleResponse(response);
    return normalizeExamMutationResponse(data, 'Đã gửi request chờ duyệt tạo bộ đề.');
};

// Cập nhật bộ đề
export const updateExam = async (payload) => {
    const { id, category, name, time, durationMinutes, questions, type = 'multiple-choice' } = payload;
    const finalTime = time !== undefined ? time : durationMinutes;

    const body = {
        name,
        time: finalTime,
        questions,
        category,
        status: payload.status,
    };

    let response;

    if (type === 'essay') {
        const cat = category || 'undefined';
        response = await apiFetch(`/api/essay-exams/${cat}/${id}`, {
            method: 'PUT',
            body: JSON.stringify(body)
        });
    } else {
        const resolvedCategory = category;
        response = await apiFetch(`/api/categories/${resolvedCategory}/exams/${id}`, {
            method: 'PUT',
            body: JSON.stringify(body)
        });
    }

    const data = await handleResponse(response);
    return normalizeExamMutationResponse(data, 'Đã gửi request chờ duyệt cập nhật bộ đề.');
};

// Lấy danh sách bộ đề theo loại + danh mục (dùng cho auto-name)
export const listExamsByCategory = async ({ category, type = 'multiple-choice' } = {}) => {
    let response;

    if (type === 'essay') {
        const query = category ? `?category=${encodeURIComponent(category)}` : '';
        response = await apiFetch(`/api/essay-exams${query}`);
    } else {
        const resolvedCategory = category || 'CO_SO';
        response = await apiFetch(`/api/categories/${resolvedCategory}/exams`);
    }

    const payload = await handleResponse(response);
    return payload?.data || [];
};

// Lấy tất cả bộ đề - gộp từ nhiều nguồn
export const getAllExams = async () => {
    try {
        const coSoId = 'CO_SO';
        const chuyenMonId = 'CHUYEN_MON';

        // Gọi song song 3 API
        const [coSoData, chuyenMonData, essayData] = await Promise.all([
            listExamsByCategory({ category: coSoId, type: 'multiple-choice' }),
            listExamsByCategory({ category: chuyenMonId, type: 'multiple-choice' }),
            listExamsByCategory({ type: 'essay' })
        ]);

        // Chuẩn hóa dữ liệu
        const norm = (item, type, category) => ({
            ...item,
            id: item.id || item._id,
            type,
            category,
            status: String(item?.status || 'active').trim() || 'active',
        });

        const coSoExams = Array.isArray(coSoData) ? coSoData.map(e => norm(e, 'multiple-choice', 'CO_SO')) : [];
        const chuyenMonExams = Array.isArray(chuyenMonData) ? chuyenMonData.map(e => norm(e, 'multiple-choice', 'CHUYEN_MON')) : [];
        const essays = Array.isArray(essayData) ? essayData.map(e => norm(e, 'essay', e.category || 'unknown')) : [];

        // Gộp và sắp xếp mới nhất lên trước
        const all = [...coSoExams, ...chuyenMonExams, ...essays];
        return all.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    } catch (error) {
        console.error('Lỗi khi lấy bộ đề:', error);
        return [];
    }
};

// Lấy chi tiết 1 bộ đề - tối ưu hóa API
export const getExamById = async (id, categoryHint, typeHint) => {
    // Nếu có đủ thông tin, gọi trực tiếp API chi tiết
    if (categoryHint && typeHint) {
        try {
            let response;
            if (typeHint === 'essay') {
                response = await apiFetch(`/api/essay-exams/${categoryHint}/${id}`);
            } else {
                const resolvedCategory = categoryHint;
                response = await apiFetch(`/api/categories/${resolvedCategory}/exams/${id}`);
            }
            const data = (await handleResponse(response))?.data;
            if (data) {
                return {
                    ...data,
                    id: data.id || data._id,
                    type: typeHint,
                    category: categoryHint
                };
            }
        } catch (error) {
            console.warn('Không thể lấy chi tiết bộ đề theo hint, thử tìm kiếm toàn bộ...', error);
        }
    }

    // Fallback: Tìm trong toàn bộ danh sách (nếu không có hint hoặc ID sai hint)
    const all = await getAllExams();
    const found = all.find(e => e.id === id);

    if (!found) {
        throw new Error('Không tìm thấy bộ đề hoặc bộ đề đã bị xóa.');
    }

    return found;
};

// Xóa bộ đề
export const deleteExam = async (payload) => {
    let id, type, category;

    if (typeof payload === 'object') {
        id = payload.id;
        type = payload.type;
        category = payload.category;
    } else {
        id = payload;
        type = 'multiple-choice';
        category = 'CO_SO';
    }

    if (!id) throw new Error('Thiếu ID bộ đề');

    if (type === 'essay') {
        const cat = category || 'undefined';
        const response = await apiFetch(`/api/essay-exams/${cat}/${id}`, { method: 'DELETE' });
        if (response.status === 204) return true;
        const data = await handleResponse(response);
        return normalizeExamMutationResponse(data, 'Đã gửi request chờ duyệt xóa bộ đề.');
    } else {
        const resolvedCategory = category || 'CO_SO';
        const response = await apiFetch(`/api/categories/${resolvedCategory}/exams/${id}`, { method: 'DELETE' });
        if (response.status === 204) return true;
        const data = await handleResponse(response);
        return normalizeExamMutationResponse(data, 'Đã gửi request chờ duyệt xóa bộ đề.');
    }
};

// Kiểm tra trùng tên
export const checkDuplicateName = async (name, category, type = 'multiple-choice', excludeId = null) => {
    let contextId;

    if (type === 'essay') {
        contextId = category;
    } else {
        contextId = category || 'CO_SO';
    }

    const query = new URLSearchParams({
        name,
        contextId,
        type,
        ...(excludeId && { excludeId })
    });

    const response = await apiFetch(`/api/check-duplicate?${query.toString()}`);
    return handleResponse(response);
};

// Random câu hỏi trắc nghiệm theo tỷ lệ ưu tiên
export const randomMultipleChoiceQuestions = async (category) => {
    const response = await apiFetch(`/api/categories/${category}/exams/random-questions`);
    const payload = await handleResponse(response);
    return payload?.data || {};
};

// Cập nhật nhanh trạng thái cho nhiều bộ đề.
export const bulkUpdateExamStatus = async (examIds = [], status = '') => {
    const normalizedExamIds = Array.isArray(examIds)
        ? examIds.map((item) => String(item || '').trim()).filter(Boolean)
        : [];
    if (normalizedExamIds.length === 0) {
        throw new Error('Vui lòng chọn ít nhất 1 bộ đề.');
    }

    const normalizedStatus = String(status || '').trim();
    if (!['active', 'inactive', 'outDate'].includes(normalizedStatus)) {
        throw new Error('Vui lòng chọn trạng thái hợp lệ.');
    }

    const response = await apiFetch('/api/exams/status/bulk-update', {
        method: 'POST',
        body: JSON.stringify({
            examIds: normalizedExamIds,
            status: normalizedStatus,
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
