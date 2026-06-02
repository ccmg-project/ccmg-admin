// API quản lý câu hỏi - trắc nghiệm và tự luận
import { apiFetch, handleResponse } from './apiClient';
import {
    capitalizeFirstCharacter,
    normalizeOptionText,
    normalizeQuestionContent,
} from '../utils/stringUtils';

const getLabel = (index) => String.fromCharCode(65 + index);
const FALLBACK_TEMPLATE_FILE_NAME = 'import_qbroker_template.xlsx';
const FALLBACK_EXPORT_FILE_NAME = 'export_qbroker_questions.xlsx';
const IMPORT_CONFIRM_POLL_INTERVAL_MS = 1500;
const IMPORT_CONFIRM_POLL_TIMEOUT_MS = 10 * 60 * 1000;
const QUESTION_VOICE_TTS_POLL_INTERVAL_MS = 1500;
const QUESTION_VOICE_TTS_POLL_TIMEOUT_MS = 2 * 60 * 1000;
const QUESTION_AUDIO_CDN_BASE = String(process.env.REACT_APP_AWS_S3_CDN_URL || '').trim().replace(/\/+$/g, '');
const ANNOTATION_FIELD = {
    CONTENT: 'content',
    OPTION: 'option',
    EXPLANATION: 'explanation',
};

const wait = (ms) => new Promise((resolve) => {
    setTimeout(resolve, ms);
});

const normalizeAsyncJobStatus = (value) => String(value || '').trim().toLowerCase();
const normalizeAudioKey = (value) => {
    const rawValue = String(value || '').trim();
    if (!rawValue) return '';

    if (/^https?:\/\//i.test(rawValue)) {
        try {
            const parsedUrl = new URL(rawValue);
            return String(parsedUrl.pathname || '').trim().replace(/^\/+/, '');
        } catch (_) {
            return '';
        }
    }

    return rawValue.replace(/^\/+/, '');
};
const buildAudioUrlFromKey = (audioKey) => {
    const normalizedAudioKey = normalizeAudioKey(audioKey);
    if (!normalizedAudioKey) return '';
    if (!QUESTION_AUDIO_CDN_BASE) return '';
    return `${QUESTION_AUDIO_CDN_BASE}/${normalizedAudioKey}`;
};

// Polling trạng thái job bulk async cho module question để tránh timeout request lớn.
const resolveQuestionBulkAsyncResponse = async (payload, fallbackSuccessMessage) => {
    const data = payload?.data || payload;
    const mode = typeof data?.mode === 'string' ? data.mode.trim().toLowerCase() : '';
    const jobId = typeof data?.jobId === 'string' ? data.jobId.trim() : '';

    // Tương thích ngược: backend cũ hoặc nhánh sync trả kết quả trực tiếp.
    if (mode !== 'async' || !jobId) {
        return payload;
    }

    const startedAt = Date.now();
    while (Date.now() - startedAt <= IMPORT_CONFIRM_POLL_TIMEOUT_MS) {
        const jobResponse = await apiFetch(`/api/questions/bulk-actions/jobs/${jobId}`);
        const jobPayload = await handleResponse(jobResponse);
        const jobData = jobPayload?.data || jobPayload;
        const status = typeof jobData?.status === 'string' ? jobData.status.trim().toLowerCase() : '';

        if (status === 'completed') {
            return {
                ...payload,
                message: fallbackSuccessMessage || payload?.message || 'Xử lý bulk câu hỏi thành công.',
                data: jobData?.result || null,
            };
        }

        if (status === 'failed') {
            throw new Error(jobData?.error?.message || 'Xử lý bulk câu hỏi thất bại.');
        }

        await wait(IMPORT_CONFIRM_POLL_INTERVAL_MS);
    }

    throw new Error('Hệ thống đang xử lý dữ liệu nhưng vượt thời gian chờ. Vui lòng kiểm tra lại sau ít phút.');
};

// Polling job tạo giọng đọc để tránh request giữ kết nối quá lâu.
const resolveQuestionVoiceTtsJobResult = async (jobId) => {
    const normalizedJobId = String(jobId || '').trim();
    if (!normalizedJobId) {
        throw new Error('Thiếu jobId để theo dõi tiến trình tạo giọng đọc.');
    }

    const startedAt = Date.now();
    while (Date.now() - startedAt <= QUESTION_VOICE_TTS_POLL_TIMEOUT_MS) {
        const response = await apiFetch(`/api/questions/voice/tts/jobs/${normalizedJobId}`);
        const payload = await handleResponse(response);
        const data = payload?.data || payload;
        const status = normalizeAsyncJobStatus(data?.status);

        if (status === 'completed') {
            const result = data?.result || {};
            const previewAudioUrl = String(
                result?.previewAudioUrl
                || result?.providerAudioUrl
                || result?.audioUrl
                || ''
            ).trim();

            return {
                jobId: normalizedJobId,
                previewAudioUrl,
                providerRequestId: String(result?.providerRequestId || '').trim(),
                result,
            };
        }

        if (status === 'failed') {
            throw new Error(data?.error?.message || 'Tạo giọng đọc thất bại.');
        }

        await wait(QUESTION_VOICE_TTS_POLL_INTERVAL_MS);
    }

    throw new Error('Hệ thống đang xử lý tạo giọng đọc nhưng vượt thời gian chờ. Vui lòng thử lại sau.');
};

const commitQuestionVoiceTtsJob = async ({
    jobId,
    questionId,
    targetType = 'question',
    optionId = '',
}) => {
    const normalizedJobId = String(jobId || '').trim();
    const normalizedQuestionId = String(questionId || '').trim();

    if (!normalizedJobId) {
        throw new Error('Thiếu jobId để xác nhận lưu audio.');
    }
    if (!normalizedQuestionId) {
        throw new Error('Thiếu ID câu hỏi để xác nhận lưu audio.');
    }

    const response = await apiFetch(`/api/questions/voice/tts/jobs/${normalizedJobId}/commit`, {
        method: 'POST',
        body: JSON.stringify({
            questionId: normalizedQuestionId,
            targetType: String(targetType || 'question').trim().toLowerCase() === 'option' ? 'option' : 'question',
            optionId: String(optionId || '').trim(),
        }),
    });
    const payload = await handleResponse(response);
    const data = payload?.data || payload;
    const audioKey = normalizeAudioKey(data?.audioKey);
    if (!audioKey) {
        throw new Error('Xác nhận lưu audio thất bại: không nhận được khóa audio.');
    }

    return {
        ...data,
        audioKey,
        audioUrl: String(data?.audioUrl || '').trim() || buildAudioUrlFromKey(audioKey),
    };
};

// Upload file audio thủ công lên S3 để dùng thay cho luồng TTS tự động.
export const uploadQuestionVoiceFile = async ({
    file,
    questionId,
    targetType = 'question',
    optionId = '',
} = {}) => {
    if (!file) {
        throw new Error('Vui lòng chọn file audio để tải lên.');
    }

    const normalizedQuestionId = String(questionId || '').trim();
    if (!normalizedQuestionId) {
        throw new Error('Thiếu ID câu hỏi để upload audio.');
    }

    const normalizedTargetType = String(targetType || 'question').trim().toLowerCase() === 'option'
        ? 'option'
        : 'question';
    const normalizedOptionId = String(optionId || '').trim();
    if (normalizedTargetType === 'option' && !normalizedOptionId) {
        throw new Error('Thiếu ID đáp án để upload audio.');
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('questionId', normalizedQuestionId);
    formData.append('targetType', normalizedTargetType);
    if (normalizedTargetType === 'option') {
        formData.append('optionId', normalizedOptionId);
    }

    const response = await apiFetch('/api/questions/voice/upload', {
        method: 'POST',
        body: formData,
    });
    const payload = await handleResponse(response);
    const data = payload?.data || payload;
    const audioKey = normalizeAudioKey(data?.audioKey);
    if (!audioKey) {
        throw new Error('Upload audio thất bại: không nhận được audio key.');
    }

    return {
        ...data,
        audioKey,
        audioUrl: String(data?.audioUrl || '').trim() || buildAudioUrlFromKey(audioKey),
        questionId: normalizedQuestionId,
        targetType: normalizedTargetType,
        optionId: normalizedTargetType === 'option' ? normalizedOptionId : '',
    };
};

const normalizeAnnotationField = (value) => {
    if (value === ANNOTATION_FIELD.OPTION) return ANNOTATION_FIELD.OPTION;
    if (value === ANNOTATION_FIELD.EXPLANATION) return ANNOTATION_FIELD.EXPLANATION;
    return ANNOTATION_FIELD.CONTENT;
};

const normalizeOptionIndex = (value) => {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 0) return null;
    return parsed;
};

const getAnnotationSourceByField = (sources = {}, field, optionIndex = null) => {
    if (field === ANNOTATION_FIELD.EXPLANATION) {
        return typeof sources.explanation === 'string' ? sources.explanation : '';
    }
    if (field === ANNOTATION_FIELD.OPTION) {
        const index = normalizeOptionIndex(optionIndex);
        if (index === null) return '';
        return typeof sources.options?.[index] === 'string' ? sources.options[index] : '';
    }
    return typeof sources.content === 'string' ? sources.content : '';
};

const sanitizeAnnotationsBySource = (annotations = [], sources = {}) => {
    if (!Array.isArray(annotations)) return [];

    const usedRangesByField = new Map();
    const getUsedRanges = (fieldKey) => {
        if (!usedRangesByField.has(fieldKey)) {
            usedRangesByField.set(fieldKey, new Set());
        }
        return usedRangesByField.get(fieldKey);
    };

    return annotations
        .map((item) => {
            const field = normalizeAnnotationField(item?.field);
            const optionIndex = field === ANNOTATION_FIELD.OPTION
                ? normalizeOptionIndex(item?.optionIndex)
                : null;
            if (field === ANNOTATION_FIELD.OPTION && optionIndex === null) return null;

            const source = getAnnotationSourceByField(sources, field, optionIndex);
            const sourceLength = source.length;
            const sourceLower = source.toLowerCase();
            const fieldKey = field === ANNOTATION_FIELD.OPTION
                ? `${ANNOTATION_FIELD.OPTION}:${optionIndex}`
                : field;
            const usedRanges = getUsedRanges(fieldKey);
            const term = normalizeQuestionContent(item?.term);
            const dictionaryId = typeof item?.dictionaryId === 'string' ? item.dictionaryId.trim() : '';
            if (!term) return null;

            let startIndex = Number(item?.startIndex);
            let endIndex = Number(item?.endIndex);
            const hasValidRange =
                Number.isInteger(startIndex) &&
                Number.isInteger(endIndex) &&
                startIndex >= 0 &&
                endIndex > startIndex &&
                (!source || endIndex <= sourceLength);

            // Tương thích dữ liệu cũ chưa có range: tìm vị trí xuất hiện đầu tiên chưa dùng.
            if (!hasValidRange && source) {
                const termLower = term.toLowerCase();
                let searchFrom = 0;
                let foundRange = null;

                while (searchFrom < sourceLength) {
                    const foundAt = sourceLower.indexOf(termLower, searchFrom);
                    if (foundAt < 0) break;

                    const candidateStart = foundAt;
                    const candidateEnd = foundAt + term.length;
                    const rangeKey = `${candidateStart}:${candidateEnd}`;

                    if (!usedRanges.has(rangeKey)) {
                        foundRange = { startIndex: candidateStart, endIndex: candidateEnd };
                        break;
                    }

                    searchFrom = foundAt + 1;
                }

                if (foundRange) {
                    startIndex = foundRange.startIndex;
                    endIndex = foundRange.endIndex;
                }
            }

            if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex)) return null;
            if (startIndex < 0 || endIndex <= startIndex) return null;
            if (source && endIndex > sourceLength) return null;

            const rangeKey = `${startIndex}:${endIndex}`;
            if (usedRanges.has(rangeKey)) return null;
            usedRanges.add(rangeKey);

            const termFromRange = source
                ? normalizeQuestionContent(source.slice(startIndex, endIndex))
                : '';
            const normalizedTerm = termFromRange || term;
            if (!normalizedTerm) return null;

            const normalizedItem = {
                term: normalizedTerm,
                dictionaryId,
                startIndex,
                endIndex,
                field,
            };
            if (field === ANNOTATION_FIELD.OPTION) {
                normalizedItem.optionIndex = optionIndex;
            }
            return normalizedItem;
        })
        .filter(Boolean)
        .sort((a, b) => {
            const order = {
                [ANNOTATION_FIELD.CONTENT]: 0,
                [ANNOTATION_FIELD.OPTION]: 1,
                [ANNOTATION_FIELD.EXPLANATION]: 2,
            };
            if (order[a.field] !== order[b.field]) return order[a.field] - order[b.field];
            if ((a.optionIndex ?? -1) !== (b.optionIndex ?? -1)) return (a.optionIndex ?? -1) - (b.optionIndex ?? -1);
            if (a.startIndex !== b.startIndex) return a.startIndex - b.startIndex;
            return a.endIndex - b.endIndex;
        });
};

const normalizeIncomingAnnotations = (annotations = []) => {
    if (!Array.isArray(annotations)) return [];

    return annotations
        .map((item) => {
            const field = normalizeAnnotationField(item?.field);
            const optionIndex = field === ANNOTATION_FIELD.OPTION
                ? normalizeOptionIndex(item?.optionIndex)
                : null;
            const term = typeof item?.term === 'string' ? item.term.trim() : '';
            const dictionaryId = typeof item?.dictionaryId === 'string' ? item.dictionaryId.trim() : '';
            const rawStart = Number(item?.startIndex);
            const rawEnd = Number(item?.endIndex);
            const startIndex = Number.isInteger(rawStart) && rawStart >= 0 ? rawStart : null;
            const endIndex = Number.isInteger(rawEnd) && rawEnd > (startIndex ?? -1) ? rawEnd : null;

            if (!term) return null;
            if (field === ANNOTATION_FIELD.OPTION && optionIndex === null) return null;

            return {
                term,
                dictionaryId,
                startIndex,
                endIndex,
                field,
                ...(field === ANNOTATION_FIELD.OPTION ? { optionIndex } : {}),
            };
        })
        .filter(Boolean)
        .sort((a, b) => {
            const order = {
                [ANNOTATION_FIELD.CONTENT]: 0,
                [ANNOTATION_FIELD.OPTION]: 1,
                [ANNOTATION_FIELD.EXPLANATION]: 2,
            };
            if (order[a.field] !== order[b.field]) return order[a.field] - order[b.field];
            if ((a.optionIndex ?? -1) !== (b.optionIndex ?? -1)) return (a.optionIndex ?? -1) - (b.optionIndex ?? -1);
            const aStart = Number.isInteger(a.startIndex) ? a.startIndex : Number.MAX_SAFE_INTEGER;
            const bStart = Number.isInteger(b.startIndex) ? b.startIndex : Number.MAX_SAFE_INTEGER;
            if (aStart !== bStart) return aStart - bStart;
            const aEnd = Number.isInteger(a.endIndex) ? a.endIndex : Number.MAX_SAFE_INTEGER;
            const bEnd = Number.isInteger(b.endIndex) ? b.endIndex : Number.MAX_SAFE_INTEGER;
            return aEnd - bEnd;
        });
};

const getFileNameFromContentDisposition = (value) => {
    if (!value) return '';

    const utf8Match = value.match(/filename\*=UTF-8''([^;]+)/i);
    if (utf8Match?.[1]) {
        return decodeURIComponent(utf8Match[1]);
    }

    const plainMatch = value.match(/filename=\"?([^\";]+)\"?/i);
    return plainMatch?.[1] || '';
};

const downloadExcelFromApi = async (url, fallbackFileName) => {
    const response = await apiFetch(url);
    if (!response.ok) {
        await handleResponse(response);
    }

    const fileName = getFileNameFromContentDisposition(response.headers.get('content-disposition'))
        || fallbackFileName;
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

// Chuyển đổi dữ liệu đáp án từ API về format FE
const mapOptionsFromFirestore = (apiQuestion) => {
    if (Array.isArray(apiQuestion.options) && apiQuestion.options.length > 0) {
        return apiQuestion.options.map((opt, idx) => ({
            id: opt._id || opt.id || `opt-${idx}`,
            _id: opt._id || opt.id || '',
            text: opt.text || '',
            label: opt.key || getLabel(idx),
            isCorrect: Boolean(opt.isCorrect),
            audioKey: normalizeAudioKey(opt.audioKey),
            audioUrl: String(opt.audioUrl || '').trim() || buildAudioUrlFromKey(opt.audioKey),
        }));
    }

    // Mặc định trả về 4 options rỗng nếu không có dữ liệu
    return Array(4).fill(null).map((_, idx) => ({
        id: `new-${idx}`,
        _id: '',
        text: '',
        label: getLabel(idx),
        isCorrect: false,
        audioKey: '',
        audioUrl: '',
    }));
};

// Map câu hỏi trắc nghiệm từ API
const mapQuestionFromApi = (apiQuestion, category) => {
    const mappedOptions = mapOptionsFromFirestore(apiQuestion);
    return {
        id: apiQuestion._id || apiQuestion.id,
        type: 'multiple-choice',
        content: apiQuestion.content || '',
        options: mappedOptions,
        keywords: Array.isArray(apiQuestion.keywords) ? apiQuestion.keywords : [],
        category: apiQuestion.category || category || 'CO_SO',
        group: apiQuestion.group || '',
        annotations: normalizeIncomingAnnotations(apiQuestion.annotations),
        isVerified: Boolean(apiQuestion.isVerified),
        explanation: apiQuestion.explanation || '',
        youtubeUrl: apiQuestion.youtubeUrl || '',
        audioKey: normalizeAudioKey(apiQuestion.audioKey),
        audioUrl: String(apiQuestion.audioUrl || '').trim() || buildAudioUrlFromKey(apiQuestion.audioKey),
        topicNumber: apiQuestion.topicNumber ? Number(apiQuestion.topicNumber) : null,
        status: String(apiQuestion.status || 'active').trim() || 'active',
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
        annotations: normalizeIncomingAnnotations(apiEssay.annotations),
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
    // Chuẩn hóa nội dung trước khi gửi API để đồng bộ với backend.
    const normalizedContent = capitalizeFirstCharacter(normalizeQuestionContent(question.content));
    const normalizedOptions = question.options.map((opt, idx) => ({
        _id: String(opt?._id || opt?.id || '').trim() || undefined,
        text: normalizeOptionText(opt.text, opt.key || opt.label || getLabel(idx)),
        isCorrect: opt.isCorrect,
        key: opt.label || getLabel(idx),
        // Luôn gửi audioKey từng đáp án để backend lưu ổn định theo optionId.
        audioKey: normalizeAudioKey(opt?.audioKey),
    }));

    return {
        id: question.id,
        content: normalizedContent,
        options: normalizedOptions,
        keywords: Array.isArray(question.keywords) ? question.keywords : [],
        isVerified: Boolean(question.isVerified),
        isLawUpdating: Boolean(question.isLawUpdating),
        isPriority: Boolean(question.isPriority),
        status: String(question.status || 'active').trim() || 'active',
        annotations: sanitizeAnnotationsBySource(question.annotations, {
            content: normalizedContent,
            explanation: question.explanation || '',
            options: normalizedOptions.map((option) => option.text || ''),
        }),
        explanation: question.explanation || '',
        youtubeUrl: question.youtubeUrl || question.explanationUrl || '', // Fallback từ explanationUrl
        // Chỉ lưu key object trên S3 để dễ đổi CDN/domain mà không phải sửa dữ liệu.
        audioKey: normalizeAudioKey(question.audioKey),
        category: question.category || 'CO_SO',
        topicNumber: question.topicNumber ? Number(question.topicNumber) : null,
        group: question.group || '',
        // Marker dành riêng cho luồng commit voice: giúp backend phân biệt lần tái tạo audio với submit không đổi.
        voiceCommitMarker: String(question.voiceCommitMarker || '').trim(),
    };
};

const isApprovalQueuePayload = (payload) => {
    const requestId = payload?.data?.requestId;
    const status = payload?.data?.status;
    return Boolean(requestId && status);
};

// Chuẩn bị payload tạo câu hỏi tự luận
const buildEssayPayload = (question) => {
    const normalizedContent = capitalizeFirstCharacter(normalizeQuestionContent(question.content));
    return {
        id: question.id,
        content: normalizedContent,
        category: question.category || 'CO_SO',
        topicNumber: question.topicNumber ? Number(question.topicNumber) : null,
        keywords: Array.isArray(question.keywords) ? question.keywords : [],
        isVerified: Boolean(question.isVerified),
        isLawUpdating: Boolean(question.isLawUpdating),
        isPriority: Boolean(question.isPriority),
        annotations: sanitizeAnnotationsBySource(question.annotations, {
            content: normalizedContent,
            explanation: '',
            options: [],
        }),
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
        if (isApprovalQueuePayload(payload)) {
            return {
                queued: true,
                message: payload.message || 'Đã gửi yêu cầu chờ duyệt.',
                request: payload.data,
            };
        }
        return mapEssayFromApi(payload?.data ?? {}, question.category);
    }

    const resolvedCategory = question.category || 'CO_SO';
    const body = buildMultipleChoicePayload(question);
    const pendingVoiceJobId = String(question.pendingVoiceJobId || '').trim();
    const pendingVoiceCommits = Array.isArray(question.pendingVoiceCommits)
        ? question.pendingVoiceCommits
        : [];
    const normalizedPendingVoiceCommits = pendingVoiceCommits
        .map((item) => {
            const normalizedJobId = String(item?.jobId || '').trim();
            if (!normalizedJobId) return null;
            const normalizedTargetType = String(item?.targetType || 'question').trim().toLowerCase() === 'option'
                ? 'option'
                : 'question';
            const normalizedOptionId = String(item?.optionId || '').trim();
            if (normalizedTargetType === 'option' && !normalizedOptionId) return null;
            return {
                jobId: normalizedJobId,
                targetType: normalizedTargetType,
                optionId: normalizedOptionId,
            };
        })
        .filter(Boolean);

    // Tương thích ngược: nếu luồng cũ chỉ truyền pendingVoiceJobId thì tự quy đổi về commit câu hỏi.
    if (pendingVoiceJobId && !normalizedPendingVoiceCommits.some((item) => item.targetType === 'question')) {
        normalizedPendingVoiceCommits.unshift({
            jobId: pendingVoiceJobId,
            targetType: 'question',
            optionId: '',
        });
    }

    if (normalizedPendingVoiceCommits.length > 0) {
        if (!isUpdate) {
            throw new Error('Chỉ có thể lưu audio tự động cho câu hỏi đã có ID.');
        }

        // Gom kết quả commit trước khi gọi API lưu câu hỏi để tránh trạng thái nửa vời.
        const optionAudioKeyMap = new Map();
        for (const commitItem of normalizedPendingVoiceCommits) {
            const committedVoice = await commitQuestionVoiceTtsJob({
                jobId: commitItem.jobId,
                questionId: question.id,
                targetType: commitItem.targetType,
                optionId: commitItem.optionId,
            });
            if (commitItem.targetType === 'option') {
                optionAudioKeyMap.set(commitItem.optionId, committedVoice.audioKey);
                continue;
            }
            body.audioKey = committedVoice.audioKey;
        }

        if (optionAudioKeyMap.size > 0) {
            body.options = body.options.map((option) => {
                const optionId = String(option?._id || option?.id || option?.optionId || '').trim();
                if (!optionId) return option;
                const committedAudioKey = optionAudioKeyMap.get(optionId);
                if (!committedAudioKey) return option;
                return {
                    ...option,
                    audioKey: committedAudioKey,
                };
            });
        }
    }
    const url = isUpdate ? `/api/categories/${resolvedCategory}/questions/${question.id}` : `/api/categories/${resolvedCategory}/questions`;
    const method = isUpdate ? 'PUT' : 'POST';

    const response = await apiFetch(url, {
        method,
        body: JSON.stringify(body),
    });
    const payload = await handleResponse(response);
    if (isApprovalQueuePayload(payload)) {
        return {
            queued: true,
            message: payload.message || 'Đã gửi yêu cầu chờ duyệt.',
            request: payload.data,
        };
    }
    return mapQuestionFromApi(payload?.data ?? {}, resolvedCategory);
};

// Xóa câu hỏi
export const deleteQuestion = async (category, questionId, type = 'multiple-choice') => {
    if (type === 'essay') {
        const response = await apiFetch(`/api/essays/${questionId}`, { method: 'DELETE' });
        const payload = await handleResponse(response);
        if (isApprovalQueuePayload(payload)) {
            return {
                queued: true,
                message: payload.message || 'Đã gửi yêu cầu xóa chờ duyệt.',
                request: payload.data,
            };
        }
        return payload;
    }
    const response = await apiFetch(`/api/categories/${category}/questions/${questionId}`, { method: 'DELETE' });
    const payload = await handleResponse(response);
    if (isApprovalQueuePayload(payload)) {
        return {
            queued: true,
            message: payload.message || 'Đã gửi yêu cầu xóa chờ duyệt.',
            request: payload.data,
        };
    }
    return payload;
};

// Kiểm tra trùng theo category + nội dung + bộ đáp án + đáp án đúng.
export const checkDuplicate = async (content, type, group, excludeId = null, options = []) => {
    const normalizedContent = normalizeQuestionContent(content);
    const normalizedOptions = Array.isArray(options)
        ? options.map((option, index) => {
            const key = option?.key || option?.label || getLabel(index);
            return {
                key,
                label: key,
                text: normalizeOptionText(option?.text, key),
                isCorrect: Boolean(option?.isCorrect),
            };
        })
        : [];

    const response = await apiFetch('/api/check-duplicate', {
        method: 'POST',
        body: JSON.stringify({
            content: normalizedContent,
            type,
            group,
            excludeId,
            options: normalizedOptions,
        }),
    });
    return handleResponse(response);
};

// Tạo audio giọng đọc ở chế độ preview: chỉ tạo job và chờ hoàn tất, chưa upload S3.
export const generateQuestionVoiceFromText = async ({
    text,
    voiceCode = '',
    speedRate = 1,
    questionId = '',
    targetType = 'question',
    optionId = '',
} = {}) => {
    const normalizedQuestionId = String(questionId || '').trim();
    if (!normalizedQuestionId) {
        throw new Error('Thiếu ID câu hỏi. Vui lòng lưu câu hỏi trước khi tạo giọng đọc.');
    }

    // Giới hạn tốc độ đọc ngay từ frontend để tránh request sai sang backend.
    const normalizedSpeedRate = Number.parseFloat(String(speedRate ?? '').trim());
    const resolvedSpeedRate = Number.isFinite(normalizedSpeedRate)
        ? Math.min(2, Math.max(0.5, Number(normalizedSpeedRate.toFixed(2))))
        : 1;

    const response = await apiFetch('/api/questions/voice/tts/jobs', {
        method: 'POST',
        body: JSON.stringify({
            text,
            voiceCode,
            speedRate: resolvedSpeedRate,
            questionId: normalizedQuestionId,
            targetType: String(targetType || 'question').trim().toLowerCase() === 'option' ? 'option' : 'question',
            optionId: String(optionId || '').trim(),
        }),
    });

    const payload = await handleResponse(response);
    const data = payload?.data || payload;
    const jobId = String(data?.jobId || '').trim();
    if (!jobId) {
        throw new Error('Không nhận được jobId từ hệ thống tạo giọng đọc.');
    }

    const resolved = await resolveQuestionVoiceTtsJobResult(jobId);
    return {
        ...resolved,
        jobId,
    };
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

// Kiểm tra câu hỏi có xuất hiện trong examhistories hay không để bật/tắt nút đồng bộ snapshot.
export const getQuestionExamHistoryUsage = async (category, questionId) => {
    const response = await apiFetch(`/api/categories/${category}/questions/${questionId}/exam-histories/usage`);
    return handleResponse(response);
};

// Đồng bộ snapshot câu hỏi hiện tại vào examhistories theo cơ chế async job.
export const syncQuestionExamHistories = async (category, questionId) => {
    const response = await apiFetch(`/api/categories/${category}/questions/${questionId}/exam-histories/sync`, {
        method: 'POST',
        body: JSON.stringify({ async: true }),
    });

    const payload = await handleResponse(response);
    if (isApprovalQueuePayload(payload)) {
        return {
            queued: true,
            message: payload.message || 'Đã gửi yêu cầu đồng bộ lịch sử thi, chờ duyệt.',
            request: payload.data,
        };
    }

    return resolveQuestionBulkAsyncResponse(payload, 'Đã đồng bộ snapshot câu hỏi vào lịch sử thi.');
};

// Cập nhật nhanh chuyên đề cho nhiều câu hỏi trắc nghiệm.
export const bulkUpdateQuestionTopicNumber = async (questionIds = [], topicNumber) => {
    const normalizedQuestionIds = Array.isArray(questionIds)
        ? questionIds.map((item) => String(item || '').trim()).filter(Boolean)
        : [];
    if (normalizedQuestionIds.length === 0) {
        throw new Error('Vui lòng chọn ít nhất 1 câu hỏi.');
    }

    const parsedTopicNumber = Number(topicNumber);
    if (!Number.isInteger(parsedTopicNumber) || parsedTopicNumber < 1 || parsedTopicNumber > 14) {
        throw new Error('Vui lòng chọn chuyên đề hợp lệ (1-14).');
    }

    const response = await apiFetch('/api/questions/topic-number/bulk-update', {
        method: 'POST',
        body: JSON.stringify({
            questionIds: normalizedQuestionIds,
            topicNumber: parsedTopicNumber,
            async: true,
        }),
    });

    const payload = await handleResponse(response);
    return resolveQuestionBulkAsyncResponse(payload, 'Đã xử lý cập nhật chuyên đề hàng loạt.');
};

// Cập nhật nhanh trạng thái cho nhiều câu hỏi trắc nghiệm.
export const bulkUpdateQuestionStatus = async (questionIds = [], status = '') => {
    const normalizedQuestionIds = Array.isArray(questionIds)
        ? questionIds.map((item) => String(item || '').trim()).filter(Boolean)
        : [];
    if (normalizedQuestionIds.length === 0) {
        throw new Error('Vui lòng chọn ít nhất 1 câu hỏi.');
    }

    const normalizedStatus = String(status || '').trim();
    if (!['active', 'inactive', 'outDate'].includes(normalizedStatus)) {
        throw new Error('Vui lòng chọn trạng thái hợp lệ.');
    }

    const response = await apiFetch('/api/questions/status/bulk-update', {
        method: 'POST',
        body: JSON.stringify({
            questionIds: normalizedQuestionIds,
            status: normalizedStatus,
            async: true,
        }),
    });

    const payload = await handleResponse(response);
    return resolveQuestionBulkAsyncResponse(payload, 'Đã xử lý cập nhật trạng thái hàng loạt.');
};

// Xóa nhanh nhiều câu hỏi trắc nghiệm theo danh sách id.
export const bulkDeleteMultipleChoiceQuestions = async (questionIds = [], topicNumber = null) => {
    const normalizedQuestionIds = Array.isArray(questionIds)
        ? questionIds.map((item) => String(item || '').trim()).filter(Boolean)
        : [];
    if (normalizedQuestionIds.length === 0) {
        throw new Error('Vui lòng chọn ít nhất 1 câu hỏi để xóa.');
    }

    const parsedTopicNumber = Number(topicNumber);
    const payload = {
        questionIds: normalizedQuestionIds,
    };
    if (Number.isInteger(parsedTopicNumber) && parsedTopicNumber >= 1 && parsedTopicNumber <= 14) {
        payload.topicNumber = parsedTopicNumber;
    }

    const response = await apiFetch('/api/questions/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({
            ...payload,
            async: true,
        }),
    });

    const responsePayload = await handleResponse(response);
    return resolveQuestionBulkAsyncResponse(responsePayload, 'Đã xử lý xóa nhanh câu hỏi hàng loạt.');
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

    // Gửi xác nhận theo chế độ async để tránh timeout khi import file lớn.
    const response = await apiFetch(`/api/categories/${category}/questions/import/confirm`, {
        method: 'POST',
        body: JSON.stringify({ previewId, async: true }),
    });
    const payload = await handleResponse(response);
    const data = payload?.data || payload;
    const mode = typeof data?.mode === 'string' ? data.mode.trim().toLowerCase() : '';
    const jobId = typeof data?.jobId === 'string' ? data.jobId.trim() : '';

    // Tương thích ngược: backend cũ/sync vẫn trả kết quả trực tiếp.
    if (mode !== 'async' || !jobId) {
        return payload;
    }

    const startedAt = Date.now();
    while (Date.now() - startedAt <= IMPORT_CONFIRM_POLL_TIMEOUT_MS) {
        const jobResponse = await apiFetch(`/api/categories/${category}/questions/import/confirm/jobs/${jobId}`);
        const jobPayload = await handleResponse(jobResponse);
        const jobData = jobPayload?.data || jobPayload;
        const status = typeof jobData?.status === 'string' ? jobData.status.trim().toLowerCase() : '';

        if (status === 'completed') {
            return {
                ...payload,
                message: jobPayload?.message || payload?.message || 'Lưu câu hỏi import thành công.',
                data: jobData?.result || null,
            };
        }

        if (status === 'failed') {
            throw new Error(jobData?.error?.message || 'Xác nhận import thất bại.');
        }

        await wait(IMPORT_CONFIRM_POLL_INTERVAL_MS);
    }

    throw new Error('Hệ thống đang xử lý import nhưng vượt thời gian chờ. Vui lòng kiểm tra lại sau ít phút.');
};

// Tải file Excel mẫu cho chức năng import câu hỏi
export const downloadQuestionImportTemplate = async () => {
    await downloadExcelFromApi('/api/questions/import/template', FALLBACK_TEMPLATE_FILE_NAME);
};

// Tải file Excel export toàn bộ ngân hàng câu hỏi
export const downloadAllQuestionsExport = async () => {
    await downloadExcelFromApi('/api/questions/export', FALLBACK_EXPORT_FILE_NAME);
};

export default {
    listQuestionsByCategory,
    listEssayQuestions,
    getQuestionById,
    createOrUpdateQuestion,
    deleteQuestion,
    checkDuplicate,
    checkBatchExistence,
    uploadQuestionVoiceFile,
    bulkUpdateQuestionTopicNumber,
    bulkUpdateQuestionStatus,
    bulkDeleteMultipleChoiceQuestions,
    importQuestionsFromSpreadsheet,
    confirmQuestionsImport,
    checkQuestionUsage,
    getQuestionExamHistoryUsage,
    syncQuestionExamHistories,
    downloadQuestionImportTemplate,
    downloadAllQuestionsExport,
};
