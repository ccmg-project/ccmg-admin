// API quản lý câu hỏi - trắc nghiệm và tự luận
import { apiFetch, handleResponse } from './apiClient';
import { getCourseIdForCategory } from './courseCatalog';

const getLabel = (index) => String.fromCharCode(65 + index);

// Chuyển đổi dữ liệu đáp án từ Firestore về format FE
const mapOptionsFromFirestore = (apiQuestion) => {
    // Trường hợp answers là object { A: 'text', B: 'text', ... }
    // Note: Cách này hơi cũ và fix cứng key, nhưng vẫn hỗ trợ để tương thích ngược
    if (apiQuestion.answers && typeof apiQuestion.answers === 'object' && !Array.isArray(apiQuestion.answers)) {
        return Object.keys(apiQuestion.answers).sort().map((label, index) => {
            const text = apiQuestion.answers[label];
            const isCorrectIndex = String(apiQuestion.correctIndex) === String(index);
            return {
                id: label,
                text: text || '',
                label: label,
                isCorrect: isCorrectIndex
            };
        });
    }

    // Trường hợp options là array (cấu trúc mới chuẩn hơn)
    if (Array.isArray(apiQuestion.options)) {
        return apiQuestion.options.map((opt, idx) => ({
            id: opt._id || opt.id || `opt-${idx}`,
            text: opt.text || '',
            label: getLabel(idx),
            isCorrect: Boolean(opt.isCorrect)
        }));
    }

    // Mặc định trả về 4 options rỗng nếu không có dữ liệu
    return Array(4).fill(null).map((_, idx) => ({
        id: `new-${idx}`,
        text: '',
        label: getLabel(idx),
        isCorrect: false
    }));
};

// Map câu hỏi trắc nghiệm từ API
const mapQuestionFromApi = (apiQuestion, category) => {
    return {
        id: apiQuestion._id || apiQuestion.id,
        type: 'multiple-choice',
        content: apiQuestion.content || '',
        options: mapOptionsFromFirestore(apiQuestion),
        hint: apiQuestion.hint || '',
        keywords: Array.isArray(apiQuestion.keywords) ? apiQuestion.keywords : [],
        category: category || apiQuestion.group || 'co-so',
        group: apiQuestion.group || category || 'co-so',
        isVerified: Boolean(apiQuestion.isVerified),
        explanation: apiQuestion.explanation || '',
        youtubeUrl: apiQuestion.youtubeUrl || '',
        usedInExams: Array.isArray(apiQuestion.usedInExams) ? apiQuestion.usedInExams : [],
        createdAt: apiQuestion.createdAt ? new Date(apiQuestion.createdAt) : new Date(),
        updatedAt: apiQuestion.updatedAt ? new Date(apiQuestion.updatedAt) : new Date(),
    };
};

// Map câu hỏi tự luận từ API
const mapEssayFromApi = (apiEssay, category) => {
    return {
        id: apiEssay._id || apiEssay.id,
        type: 'essay',
        content: apiEssay.content || '',
        hint: apiEssay.hint || '',
        category: category || apiEssay.category || '',
        group: apiEssay.group || '',
        keywords: Array.isArray(apiEssay.keywords) ? apiEssay.keywords : [],
        isVerified: Boolean(apiEssay.isVerified),
        createdAt: apiEssay.createdAt ? new Date(apiEssay.createdAt) : new Date(),
        updatedAt: apiEssay.updatedAt ? new Date(apiEssay.updatedAt) : new Date(),
    };
};

// Chuẩn bị payload tạo câu hỏi trắc nghiệm
const buildMultipleChoicePayload = (question) => {
    // Map dynamic options từ form
    const answers = question.options.map((option, index) => {
        return {
            text: option.text || '',
            label: getLabel(index)
        };
    });

    const correctIdx = question.options.findIndex(opt => opt.isCorrect);

    return {
        id: question.id,
        content: question.content,
        answers: answers, // Gửi array answers
        options: question.options.map((opt, idx) => ({ // Gửi cả options đầy đủ nếu backend cần lưu cấu trúc gốc
            text: opt.text || '',
            isCorrect: opt.isCorrect,
            id: opt.id || `opt-${idx}`
        })),
        // Note: Backend hiện tại có vẻ dùng 'answers' để hiển thị A,B,C,D. 
        // Nếu backend đã update để dùng 'options' array thì tốt. 
        // Giữ cả 2 để an toàn hoặc chỉ modify 'answers' nếu backend map từ đó.
        // Theo code cũ: `answers` là array object {text, label}.

        correctIndex: correctIdx !== -1 ? String(correctIdx) : '0',
        hint: question.hint || '',
        keywords: Array.isArray(question.keywords) ? question.keywords : [],
        isVerified: Boolean(question.isVerified),
        explanation: question.explanation || '',
        explanationUrl: question.explanationUrl || '',
        group: question.group || 'co-so',
        category: question.group || 'co-so'
    };
};

// Chuẩn bị payload tạo câu hỏi tự luận
const buildEssayPayload = (question) => {
    let groupName = '';
    if (question.group === 'co-so') groupName = 'Kiến thức cơ sở';
    else if (question.group === 'chuyen-mon') groupName = 'Kiến thức chuyên môn';
    else groupName = question.group || 'Kiến thức cơ sở';

    return {
        id: question.id,
        content: question.content,
        group: groupName,
        category: question.category || '',
        keywords: Array.isArray(question.keywords) ? question.keywords : [],
        isVerified: Boolean(question.isVerified),
        createdAt: question.createdAt || new Date(),
        updatedAt: new Date()
    };
};

// Lấy danh sách câu hỏi trắc nghiệm theo nhóm
export const listQuestionsByCategory = async (category) => {
    try {
        const courseId = getCourseIdForCategory(category);
        const response = await apiFetch(`/api/courses/${courseId}/questions`);
        const payload = await handleResponse(response);
        const questions = Array.isArray(payload?.data) ? payload.data : [];
        return questions.map((q) => mapQuestionFromApi(q, category));
    } catch (error) {
        console.error(`Lỗi khi lấy câu hỏi ${category}:`, error);
        return [];
    }
};

// Lấy danh sách câu hỏi tự luận
export const listEssayQuestions = async (category) => {
    try {
        let groupParam = '';
        if (category === 'co-so') groupParam = 'Kiến thức cơ sở';
        else if (category === 'chuyen-mon') groupParam = 'Kiến thức chuyên môn';

        const url = groupParam
            ? `/api/essays?group=${encodeURIComponent(groupParam)}`
            : '/api/essays';

        const response = await apiFetch(url);
        const payload = await handleResponse(response);
        const essays = Array.isArray(payload?.data) ? payload.data : [];
        return essays.map((e) => mapEssayFromApi(e, e.category));
    } catch (error) {
        console.error('Lỗi khi lấy câu hỏi tự luận:', error);
        return [];
    }
};

// Lấy chi tiết 1 câu hỏi
export const getQuestionById = async (questionId, category, type = 'multiple-choice') => {
    if (type === 'essay') {
        const response = await apiFetch(`/api/essays/${questionId}`);
        const payload = await handleResponse(response);
        return mapEssayFromApi(payload?.data ?? {}, payload?.data?.category);
    }

    const courseId = getCourseIdForCategory(category);
    const response = await apiFetch(`/api/courses/${courseId}/questions/${questionId}`);
    const payload = await handleResponse(response);
    return mapQuestionFromApi(payload?.data ?? {}, category);
};

// Tạo hoặc cập nhật câu hỏi
export const createOrUpdateQuestion = async (question) => {
    const isUpdate = Boolean(question.id);

    if (question.type === 'essay') {
        const body = buildEssayPayload(question);
        const url = isUpdate ? `/api/essays/${question.id}` : '/api/essays';
        const method = isUpdate ? 'PUT' : 'POST';

        const response = await apiFetch(url, {
            method,
            body: JSON.stringify(body),
        });
        const payload = await handleResponse(response);
        return mapEssayFromApi(payload?.data ?? {}, question.category);
    }

    const courseId = getCourseIdForCategory(question.group);
    const body = buildMultipleChoicePayload(question);
    const url = isUpdate ? `/api/courses/${courseId}/questions/${question.id}` : `/api/courses/${courseId}/questions`;
    const method = isUpdate ? 'PUT' : 'POST';

    const response = await apiFetch(url, {
        method,
        body: JSON.stringify(body),
    });
    const payload = await handleResponse(response);
    return mapQuestionFromApi(payload?.data ?? {}, question.group);
};

// Xóa câu hỏi
export const deleteQuestion = async (category, questionId, type = 'multiple-choice') => {
    if (type === 'essay') {
        const response = await apiFetch(`/api/essays/${questionId}`, { method: 'DELETE' });
        return handleResponse(response);
    }
    const courseId = getCourseIdForCategory(category);
    const response = await apiFetch(`/api/courses/${courseId}/questions/${questionId}`, { method: 'DELETE' });
    return handleResponse(response);
};

// Kiểm tra nội dung câu hỏi có trùng không
export const checkDuplicate = async (content, type, group, excludeId = null) => {
    // Resolve group alias to actual Course ID if multiple-choice
    let resolvedGroup = group;
    if (type === 'multiple-choice') {
        resolvedGroup = getCourseIdForCategory(group);
    }

    const response = await apiFetch('/api/check-duplicate', {
        method: 'POST',
        body: JSON.stringify({ content, type, group: resolvedGroup, excludeId }),
    });
    return handleResponse(response);
};

// Kiểm tra câu hỏi có đang được sử dụng không
export const checkQuestionUsage = async (category, questionId, type = 'multiple-choice') => {
    if (type === 'essay') {
        const response = await apiFetch(`/api/essays/${questionId}/usage?category=${encodeURIComponent(category)}`);
        return handleResponse(response);
    }
    const courseId = getCourseIdForCategory(category);
    const response = await apiFetch(`/api/courses/${courseId}/questions/${questionId}/usage`);
    return handleResponse(response);
};

// Kiểm tra danh sách câu hỏi import
export const checkBatchExistence = async (contents, category) => {
    // Resolve courseId
    const courseId = getCourseIdForCategory(category);

    const response = await apiFetch(`/api/courses/${courseId}/questions/check-existence`, {
        method: 'POST',
        body: JSON.stringify({ contents }),
    });
    return handleResponse(response);
};

export default {
    listQuestionsByCategory,
    listEssayQuestions,
    getQuestionById,
    createOrUpdateQuestion,
    deleteQuestion,
    checkDuplicate,
    checkBatchExistence,
    checkQuestionUsage,
};
