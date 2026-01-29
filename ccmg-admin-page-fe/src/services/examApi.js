// API quản lý bộ đề thi
import { apiFetch, handleResponse } from './apiClient';
import { getCourseIdForCategory } from './courseCatalog';

// Tạo bộ đề mới
export const createExam = async (payload) => {
    const { category, name, durationMinutes, questions, type = 'multiple-choice' } = payload;

    const body = {
        name,
        durationMinutes,
        questions,
        category
    };

    let response;

    if (type === 'essay') {
        response = await apiFetch('/api/essay-exams', {
            method: 'POST',
            body: JSON.stringify(body)
        });
    } else {
        const courseId = getCourseIdForCategory(category);
        response = await apiFetch(`/api/courses/${courseId}/exams`, {
            method: 'POST',
            body: JSON.stringify(body)
        });
    }

    return handleResponse(response);
};

// Cập nhật bộ đề
export const updateExam = async (payload) => {
    const { id, category, name, durationMinutes, questions, type = 'multiple-choice' } = payload;

    const body = {
        name,
        durationMinutes,
        questions,
        category
    };

    let response;

    if (type === 'essay') {
        const cat = category || 'undefined';
        response = await apiFetch(`/api/essay-exams/${cat}/${id}`, {
            method: 'PUT',
            body: JSON.stringify(body)
        });
    } else {
        const courseId = getCourseIdForCategory(category);
        response = await apiFetch(`/api/courses/${courseId}/exams/${id}`, {
            method: 'PUT',
            body: JSON.stringify(body)
        });
    }

    return handleResponse(response);
};

// Lấy tất cả bộ đề - gộp từ nhiều nguồn
export const getAllExams = async () => {
    try {
        const coSoId = getCourseIdForCategory('co-so');
        const chuyenMonId = getCourseIdForCategory('chuyen-mon');

        // Gọi song song 3 API
        const [coSoRes, chuyenMonRes, essayRes] = await Promise.all([
            apiFetch(`/api/courses/${coSoId}/exams`),
            apiFetch(`/api/courses/${chuyenMonId}/exams`),
            apiFetch('/api/essay-exams')
        ]);

        const coSoData = (await handleResponse(coSoRes))?.data || [];
        const chuyenMonData = (await handleResponse(chuyenMonRes))?.data || [];
        const essayData = (await handleResponse(essayRes))?.data || [];

        // Chuẩn hóa dữ liệu
        const norm = (item, type, category) => ({
            ...item,
            id: item.id || item._id,
            type,
            category
        });

        const coSoExams = Array.isArray(coSoData) ? coSoData.map(e => norm(e, 'multiple-choice', 'co-so')) : [];
        const chuyenMonExams = Array.isArray(chuyenMonData) ? chuyenMonData.map(e => norm(e, 'multiple-choice', 'chuyen-mon')) : [];
        const essays = Array.isArray(essayData) ? essayData.map(e => norm(e, 'essay', e.category || 'unknown')) : [];

        // Gộp và sắp xếp mới nhất lên trước
        const all = [...coSoExams, ...chuyenMonExams, ...essays];
        return all.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    } catch (error) {
        console.error("Lỗi khi lấy bộ đề:", error);
        return [];
    }
};

// Lấy chi tiết 1 bộ đề
export const getExamById = async (id, categoryHint, typeHint) => {
    const all = await getAllExams();
    const found = all.find(e => e.id === id);

    if (!found) {
        throw new Error("Không tìm thấy bộ đề hoặc bộ đề đã bị xóa.");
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
        category = 'co-so';
    }

    if (!id) throw new Error("Thiếu ID bộ đề");

    if (type === 'essay') {
        const cat = category || 'undefined';
        const response = await apiFetch(`/api/essay-exams/${cat}/${id}`, { method: 'DELETE' });
        return handleResponse(response);
    } else {
        const courseId = getCourseIdForCategory(category || 'co-so');
        const response = await apiFetch(`/api/courses/${courseId}/exams/${id}`, { method: 'DELETE' });
        return handleResponse(response);
    }
};

export default {
    createExam,
    getAllExams,
    getExamById,
    updateExam,
    deleteExam
};
