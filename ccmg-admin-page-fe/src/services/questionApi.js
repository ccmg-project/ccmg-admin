// API quản lý câu hỏi - trắc nghiệm và tự luận
import { apiFetch, handleResponse } from './apiClient';
import { normalizeOptionText, normalizeOptionsForDuplicate, normalizeQuestionContent } from '../utils/stringUtils';

const getLabel = (index) => String.fromCharCode(65 + index);
const FALLBACK_TEMPLATE_FILE_NAME = 'import_qbroker_template.xlsx';

const getFileNameFromContentDisposition = (value) => {
    if (!value) return '';

    const utf8Match = value.match(/filename\*=UTF-8''([^;]+)/i);
    if (utf8Match?.[1]) {
        return decodeURIComponent(utf8Match[1]);
    }

    const plainMatch = value.match(/filename=\"?([^\";]+)\"?/i);
    return plainMatch?.[1] || '';
};

// Chuyển đổi dữ liệu đáp án từ API về format FE
const mapOptionsFromFirestore = (apiQuestion) => {
    if (Array.isArray(apiQuestion.options) && apiQuestion.options.length > 0) {
        return apiQuestion.options.map((opt, idx) => ({
            id: opt._id || opt.id || `opt-${idx}`,
            text: opt.text || '',
            label: opt.key || getLabel(idx),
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
        keywords: Array.isArray(apiQuestion.keywords) ? apiQuestion.keywords : [],
        category: apiQuestion.category || category || 'CO_SO',
        group: apiQuestion.group || '',
        isVerified: Boolean(apiQuestion.isVerified),
        explanation: apiQuestion.explanation || '',
        youtubeUrl: apiQuestion.youtubeUrl || '',
        topicNumber: apiQuestion.topicNumber ? Number(apiQuestion.topicNumber) : null,
        usedInExams: Array.isArray(apiQuestion.usedInExams) ? apiQuestion.usedInExams : [],
        isLawUpdating: Boolean(apiQuestion.isLawUpdating),
        isPriority: Boolean(apiQuestion.isPriority),
        createdAt: apiQuestion.createdAt ? new Date(apiQuestion.createdAt) : new Date(),
        updatedAt: apiQuestion.updatedAt ? new Date(apiQuestion.updatedAt) : new Date(),
        lastEditedBy: apiQuestion.lastEditedBy || null,
    };
};

// Map câu hỏi tự luận từ API
const mapEssayFromApi = (apiEssay, category) => {
    return {
        id: apiEssay._id || apiEssay.id,
        type: 'essay',
        content: apiEssay.content || '',
        category: apiEssay.category || category || 'CO_SO',
        topicNumber: apiEssay.topicNumber ? Number(apiEssay.topicNumber) : null,
        keywords: Array.isArray(apiEssay.keywords) ? apiEssay.keywords : [],
        isVerified: Boolean(apiEssay.isVerified),
        usedInExams: Array.isArray(apiEssay.usedInExams) ? apiEssay.usedInExams : [],
        isLawUpdating: Boolean(apiEssay.isLawUpdating),
        isPriority: Boolean(apiEssay.isPriority),
        createdAt: apiEssay.createdAt ? new Date(apiEssay.createdAt) : new Date(),
        updatedAt: apiEssay.updatedAt ? new Date(apiEssay.updatedAt) : new Date(),
        lastEditedBy: apiEssay.lastEditedBy || null,
    };
};

// Chuẩn bị payload tạo câu hỏi trắc nghiệm
const buildMultipleChoicePayload = (question) => {
    return {
        id: question.id,
        content: normalizeQuestionContent(question.content),
        options: question.options.map((opt, idx) => ({
            text: normalizeOptionText(opt.text, opt.key || opt.label || getLabel(idx)),
            isCorrect: opt.isCorrect,
            key: opt.label || getLabel(idx)
        })),
        keywords: Array.isArray(question.keywords) ? question.keywords : [],
        isVerified: Boolean(question.isVerified),
        isLawUpdating: Boolean(question.isLawUpdating),
        isPriority: Boolean(question.isPriority),
        explanation: question.explanation || '',
        youtubeUrl: question.youtubeUrl || question.explanationUrl || '', // Fallback từ explanationUrl
        category: question.category || 'CO_SO',
        topicNumber: question.topicNumber ? Number(question.topicNumber) : null,
        group: question.group || '',
    };
};

// Chuẩn bị payload tạo câu hỏi tự luận
const buildEssayPayload = (question) => {
    return {
        id: question.id,
        content: normalizeQuestionContent(question.content),
        category: question.category || 'CO_SO',
        topicNumber: question.topicNumber ? Number(question.topicNumber) : null,
        keywords: Array.isArray(question.keywords) ? question.keywords : [],
        isVerified: Boolean(question.isVerified),
        isLawUpdating: Boolean(question.isLawUpdating),
        isPriority: Boolean(question.isPriority),
        createdAt: question.createdAt || new Date(),
        updatedAt: new Date()
    };
};

export const listQuestionsByCategory = async (category) => {
    try {
        const response = await apiFetch(`/api/categories/${category}/questions`);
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
        const url = category && category !== 'all'
            ? `/api/essays?category=${encodeURIComponent(category)}`
            : '/api/essays';

        const response = await apiFetch(url);
        const payload = await handleResponse(response);
        const essays = Array.isArray(payload?.data) ? payload.data : [];
        return essays.map((e) => mapEssayFromApi(e));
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

    const response = await apiFetch(`/api/categories/${category}/questions/${questionId}`);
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

    const resolvedCategory = question.category || 'CO_SO';
    const body = buildMultipleChoicePayload(question);
    const url = isUpdate ? `/api/categories/${resolvedCategory}/questions/${question.id}` : `/api/categories/${resolvedCategory}/questions`;
    const method = isUpdate ? 'PUT' : 'POST';

    const response = await apiFetch(url, {
        method,
        body: JSON.stringify(body),
    });
    const payload = await handleResponse(response);
    return mapQuestionFromApi(payload?.data ?? {}, resolvedCategory);
};

// Xóa câu hỏi
export const deleteQuestion = async (category, questionId, type = 'multiple-choice') => {
    if (type === 'essay') {
        const response = await apiFetch(`/api/essays/${questionId}`, { method: 'DELETE' });
        return handleResponse(response);
    }
    const response = await apiFetch(`/api/categories/${category}/questions/${questionId}`, { method: 'DELETE' });
    return handleResponse(response);
};

// Kiểm tra câu hỏi có trùng không (trắc nghiệm: nội dung + đáp án)
export const checkDuplicate = async (content, type, group, excludeId = null, options = []) => {
    const normalizedContent = normalizeQuestionContent(content);
    const normalizedOptions = type === 'multiple-choice'
        ? normalizeOptionsForDuplicate(
            (options || []).map((option, index) => ({
                ...option,
                key: option?.key || option?.label || getLabel(index),
            }))
        )
        : [];

    const response = await apiFetch('/api/check-duplicate', {
        method: 'POST',
        body: JSON.stringify({ content: normalizedContent, type, group, excludeId, options: normalizedOptions }),
    });
    return handleResponse(response);
};

// Kiểm tra câu hỏi có đang được sử dụng không
export const checkQuestionUsage = async (category, questionId, type = 'multiple-choice') => {
    if (type === 'essay') {
        const response = await apiFetch(`/api/essays/${questionId}/usage?category=${encodeURIComponent(category)}`);
        return handleResponse(response);
    }
    const response = await apiFetch(`/api/categories/${category}/questions/${questionId}/usage`);
    return handleResponse(response);
};

// Kiểm tra danh sách câu hỏi import
export const checkBatchExistence = async (contents, category) => {
    const normalizedContents = Array.isArray(contents)
        ? contents.map((item) => normalizeQuestionContent(item)).filter(Boolean)
        : [];

    const response = await apiFetch(`/api/categories/${category}/questions/check-existence`, {
        method: 'POST',
        body: JSON.stringify({ contents: normalizedContents }),
    });
    return handleResponse(response);
};

// Import câu hỏi từ file Excel/CSV
export const importQuestionsFromSpreadsheet = async (file, category, sheetName = '') => {
    if (!file) {
        throw new Error('Vui lòng chọn file để import.');
    }
    if (!category) {
        throw new Error('Vui lòng chọn danh mục câu hỏi.');
    }

    const formData = new FormData();
    formData.append('file', file);
    if (sheetName) {
        formData.append('sheetName', sheetName);
    }

    const response = await apiFetch(`/api/categories/${category}/questions/import`, {
        method: 'POST',
        body: formData,
    });

    return handleResponse(response);
};

// Xác nhận lưu các câu hỏi hợp lệ sau khi quét file import
export const confirmQuestionsImport = async (previewId, category) => {
    if (!previewId) {
        throw new Error('Thiếu mã phiên quét import.');
    }
    if (!category) {
        throw new Error('Thiếu danh mục câu hỏi để xác nhận import.');
    }

    const response = await apiFetch(`/api/categories/${category}/questions/import/confirm`, {
        method: 'POST',
        body: JSON.stringify({ previewId }),
    });
    return handleResponse(response);
};

// Tải file Excel mẫu cho chức năng import câu hỏi
export const downloadQuestionImportTemplate = async () => {
    const response = await apiFetch('/api/questions/import/template');
    if (!response.ok) {
        await handleResponse(response);
    }

    const fileName = getFileNameFromContentDisposition(response.headers.get('content-disposition'))
        || FALLBACK_TEMPLATE_FILE_NAME;
    const blob = await response.blob();

    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(objectUrl);
};

export default {
    listQuestionsByCategory,
    listEssayQuestions,
    getQuestionById,
    createOrUpdateQuestion,
    deleteQuestion,
    checkDuplicate,
    checkBatchExistence,
    importQuestionsFromSpreadsheet,
    confirmQuestionsImport,
    checkQuestionUsage,
    downloadQuestionImportTemplate,
};
