import {
    capitalizeFirstCharacter,
    normalizeMultilineContent,
    normalizeOptionText,
    normalizeQuestionContent,
} from '../../../utils/textSanitizer.js';

export const DICTIONARY_BULK_AUTO_ANNOTATE_ACTION = 'bulk_auto_annotate';
export const QUESTION_BULK_UPDATE_TOPIC_ACTION = 'bulk_update_topic_number';
export const QUESTION_BULK_UPDATE_STATUS_ACTION = 'bulk_update_status';
export const QUESTION_BULK_DELETE_ACTION = 'bulk_delete_question';
export const QUESTION_SYNC_EXAM_HISTORY_ACTION = 'sync_exam_history_snapshot';
export const EXAM_BULK_UPDATE_STATUS_ACTION = 'bulk_update_exam_status';
export const EXAM_TYPES = new Set(['multiple-choice', 'essay']);
const QUESTION_STATUS_VALUES = new Set(['active', 'inactive', 'outDate']);
const EXAM_STATUS_VALUES = new Set(['active', 'inactive', 'outDate']);

const sanitizeScalarValue = (value) => {
    if (value === null || value === undefined) return '';
    if (typeof value === 'string' || typeof value === 'number') return value.toString().trim();
    if (typeof value === 'object') {
        if (typeof value.toHexString === 'function') return value.toHexString().trim();
        if (typeof value.toString === 'function') {
            const normalized = value.toString().trim();
            return normalized === '[object Object]' ? '' : normalized;
        }
    }
    return '';
};

// Chuẩn hóa giá trị ID từ payload/document để dùng thống nhất khi so sánh và map dữ liệu.
export const sanitizeId = (value) => sanitizeScalarValue(value);

// Chuẩn hóa text đầu vào ở dạng chuỗi, các kiểu khác trả về chuỗi rỗng để tránh sai kiểu dữ liệu.
export const sanitizeText = (value) => (typeof value === 'string' ? value.trim() : '');

// Bảo vệ các luồng build payload: chỉ nhận plain object, loại bỏ array/null.
export const sanitizePayloadObject = (value) => (
    value && typeof value === 'object' && !Array.isArray(value) ? { ...value } : {}
);

export const normalizeIdList = (values = [], sanitizer = sanitizeId) => (
    Array.from(new Set(
        (Array.isArray(values) ? values : [])
            .map((item) => sanitizer(item))
            .filter(Boolean)
    ))
);

export const normalizeDictionaryTerm = (value) => normalizeQuestionContent(value);
export const normalizeDictionaryDefinition = (value) => normalizeMultilineContent(value);
export const normalizeTopicName = (value) => normalizeQuestionContent(value);
export const normalizeLessonName = (value) => normalizeQuestionContent(value);
export const normalizeBannerTitle = (value) => normalizeQuestionContent(value);
export const normalizeVideoAdTitle = (value) => normalizeQuestionContent(value);

export const normalizeExamType = (value, fallback = 'multiple-choice') => {
    const normalizedType = sanitizeId(value).toLowerCase();
    if (!normalizedType) return fallback;
    if (EXAM_TYPES.has(normalizedType)) return normalizedType;

    const error = new Error('Loại bộ đề không hợp lệ.');
    error.status = 400;
    throw error;
};

export const normalizeExamName = (value) => sanitizeText(value).replace(/\s+/g, ' ').trim();

export const normalizeExamTime = (value, fallback = 7200) => {
    if (value === undefined || value === null || value === '') return fallback;
    const parsedTime = Number.parseInt(value, 10);
    if (!Number.isInteger(parsedTime) || parsedTime < 1) {
        const error = new Error('Thời gian bộ đề phải là số nguyên dương.');
        error.status = 400;
        throw error;
    }
    return parsedTime;
};

// Chuẩn hóa danh sách câu hỏi bộ đề để đảm bảo đủ questionId và không trùng lặp.
export const normalizeExamQuestions = (questions = []) => {
    if (!Array.isArray(questions) || questions.length === 0) {
        const error = new Error('Danh sách câu hỏi của bộ đề không hợp lệ.');
        error.status = 400;
        throw error;
    }

    const usedQuestionIds = new Set();
    return questions.map((item, index) => {
        const questionId = sanitizeScalarValue(item?.questionId);
        if (!questionId) {
            const error = new Error(`Thiếu questionId ở vị trí ${index + 1}.`);
            error.status = 400;
            throw error;
        }

        if (usedQuestionIds.has(questionId)) {
            const error = new Error('Danh sách câu hỏi của bộ đề chứa phần tử trùng nhau.');
            error.status = 400;
            throw error;
        }
        usedQuestionIds.add(questionId);

        const parsedOrder = Number.parseInt(item?.order, 10);
        return {
            order: Number.isInteger(parsedOrder) && parsedOrder > 0 ? parsedOrder : index + 1,
            questionId,
        };
    });
};

// Chuẩn hóa nội dung câu hỏi trước khi lưu để giữ đồng nhất viết hoa đầu câu.
export const normalizeQuestionPayloadForSave = (payload = {}) => {
    const safePayload = payload && typeof payload === 'object' ? payload : {};
    return {
        ...safePayload,
        content: capitalizeFirstCharacter(normalizeQuestionContent(safePayload.content)),
    };
};

// Chuẩn hóa nội dung câu tự luận trước khi lưu.
export const normalizeEssayPayloadForSave = (payload = {}) => {
    const safePayload = payload && typeof payload === 'object' ? payload : {};
    return {
        ...safePayload,
        content: capitalizeFirstCharacter(normalizeQuestionContent(safePayload.content)),
    };
};

export const normalizeAnnouncementDate = (value, fallback = null) => {
    if (value === null || value === undefined || value === '') return fallback;
    const parsedDate = value instanceof Date ? value : new Date(value);
    return Number.isNaN(parsedDate.getTime()) ? fallback : parsedDate;
};

export const normalizeBoolean = (value, fallback = false) => {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') {
        const normalized = value.trim().toLowerCase();
        if (['true', '1', 'yes', 'on'].includes(normalized)) return true;
        if (['false', '0', 'no', 'off'].includes(normalized)) return false;
    }
    if (typeof value === 'number') return value !== 0;
    return fallback;
};

export const ensureDateRangeValid = (startDate, endDate, contextLabel = 'dữ liệu') => {
    if (startDate && endDate && endDate.getTime() <= startDate.getTime()) {
        const error = new Error(`Ngày kết thúc phải sau ngày bắt đầu (${contextLabel}).`);
        error.status = 400;
        throw error;
    }
};

export const isDifferentDate = (oldValue, newValue) => {
    const oldDate = normalizeAnnouncementDate(oldValue, null);
    const newDate = normalizeAnnouncementDate(newValue, null);
    if (!oldDate && !newDate) return false;
    if (!oldDate || !newDate) return true;
    return oldDate.getTime() !== newDate.getTime();
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const createFlexibleRegex = (value) => {
    const escaped = escapeRegex(value.trim());
    const flexibleSpaces = escaped.replace(/\s+/g, '\\s+');
    return new RegExp(`^${flexibleSpaces}$`, 'i');
};

// Chuẩn hóa option trắc nghiệm để phục vụ so trùng nội dung/đáp án.
export const sanitizeMultipleChoiceOptionsForCompare = (options = []) => (
    (Array.isArray(options) ? options : [])
        .map((option, index) => {
            const key = option?.key || option?.label || String.fromCharCode(65 + index);
            return {
                key,
                text: normalizeOptionText(option?.text || '', key),
                isCorrect: Boolean(option?.isCorrect),
            };
        })
        .filter((option) => option.text)
);

export const parseDictionaryBulkAutoAnnotatePayload = (payload = {}) => {
    const action = sanitizeId(payload?.action);
    if (action !== DICTIONARY_BULK_AUTO_ANNOTATE_ACTION) return null;

    return {
        action,
        enabled: Boolean(payload?.enabled),
        dictionaryIds: normalizeIdList(payload?.dictionaryIds, sanitizeId),
        totalTargets: Number.parseInt(payload?.totalTargets, 10) || 0,
    };
};

// Chuẩn hóa payload cập nhật chuyên đề hàng loạt để staging/apply/rollback dùng chung.
export const parseQuestionBulkUpdateTopicPayload = (payload = {}) => {
    const action = sanitizeId(payload?.action);
    const hasLegacyBulkShape = (
        Array.isArray(payload?.updates)
        || Array.isArray(payload?.items)
        || Array.isArray(payload?.sourceQuestionIds)
    );
    if (action && action !== QUESTION_BULK_UPDATE_TOPIC_ACTION) return null;
    if (!action && !hasLegacyBulkShape) return null;

    const normalizedUpdates = [];
    const seenQuestionIds = new Set();
    const updates = Array.isArray(payload?.updates) ? payload.updates : [];
    const snapshotItems = Array.isArray(payload?.items) ? payload.items : [];
    const fallbackQuestionIds = normalizeIdList(
        Array.isArray(payload?.sourceQuestionIds) ? payload.sourceQuestionIds : [],
        sanitizeId
    );
    const mergedUpdates = updates.length > 0
        ? updates
        : (
            snapshotItems.length > 0
                ? snapshotItems.map((item) => ({
                    questionId: sanitizeId(item?.questionId || item?.id),
                    category: sanitizeId(item?.category),
                    contentFingerprint: normalizeQuestionContent(
                        item?.contentFingerprint || item?.content || ''
                    ).toLowerCase(),
                    currentTopicNumber: item?.currentTopicNumber ?? item?.topicNumber ?? null,
                }))
                : fallbackQuestionIds.map((questionId) => ({ questionId }))
        );

    for (const item of mergedUpdates) {
        const questionId = sanitizeId(item?.questionId || item?.id);
        if (!questionId || seenQuestionIds.has(questionId)) continue;
        seenQuestionIds.add(questionId);

        const parsedCurrentTopicNumber = Number.parseInt(item?.currentTopicNumber, 10);
        const currentTopicNumber = Number.isInteger(parsedCurrentTopicNumber)
            ? parsedCurrentTopicNumber
            : null;
        normalizedUpdates.push({
            questionId,
            category: sanitizeId(item?.category),
            // Dùng fingerprint nhẹ để fallback map id khi test/prod lệch id.
            contentFingerprint: normalizeQuestionContent(
                item?.contentFingerprint || item?.content || ''
            ).toLowerCase(),
            currentTopicNumber,
        });
    }

    const parsedTopicNumber = Number.parseInt(payload?.topicNumber, 10);
    return {
        // Giữ action chuẩn để các tầng staging/apply/rollback nhận diện nhất quán.
        action: QUESTION_BULK_UPDATE_TOPIC_ACTION,
        topicNumber: Number.isInteger(parsedTopicNumber) ? parsedTopicNumber : null,
        updates: normalizedUpdates,
        totalTargets: Number.parseInt(payload?.totalTargets, 10) || normalizedUpdates.length,
    };
};

// Chuẩn hóa payload cập nhật trạng thái hàng loạt để staging/apply/rollback dùng chung.
export const parseQuestionBulkUpdateStatusPayload = (payload = {}) => {
    const action = sanitizeId(payload?.action);
    const hasLegacyBulkShape = (
        Array.isArray(payload?.updates)
        || Array.isArray(payload?.items)
        || Array.isArray(payload?.sourceQuestionIds)
    );
    if (action && action !== QUESTION_BULK_UPDATE_STATUS_ACTION) return null;
    if (!action && !hasLegacyBulkShape) return null;

    const normalizedUpdates = [];
    const seenQuestionIds = new Set();
    const updates = Array.isArray(payload?.updates) ? payload.updates : [];
    const snapshotItems = Array.isArray(payload?.items) ? payload.items : [];
    const fallbackQuestionIds = normalizeIdList(
        Array.isArray(payload?.sourceQuestionIds) ? payload.sourceQuestionIds : [],
        sanitizeId
    );
    const mergedUpdates = updates.length > 0
        ? updates
        : (
            snapshotItems.length > 0
                ? snapshotItems.map((item) => ({
                    questionId: sanitizeId(item?.questionId || item?.id),
                    category: sanitizeId(item?.category),
                    contentFingerprint: normalizeQuestionContent(
                        item?.contentFingerprint || item?.content || ''
                    ).toLowerCase(),
                    currentStatus: sanitizeId(item?.currentStatus || item?.status),
                }))
                : fallbackQuestionIds.map((questionId) => ({ questionId }))
        );

    for (const item of mergedUpdates) {
        const questionId = sanitizeId(item?.questionId || item?.id);
        if (!questionId || seenQuestionIds.has(questionId)) continue;
        seenQuestionIds.add(questionId);

        normalizedUpdates.push({
            questionId,
            category: sanitizeId(item?.category),
            // Dùng fingerprint nhẹ để fallback map id khi test/prod lệch id.
            contentFingerprint: normalizeQuestionContent(
                item?.contentFingerprint || item?.content || ''
            ).toLowerCase(),
            currentStatus: sanitizeId(item?.currentStatus || item?.status),
        });
    }

    const normalizedStatus = sanitizeId(payload?.status);
    return {
        // Giữ action chuẩn để các tầng staging/apply/rollback nhận diện nhất quán.
        action: QUESTION_BULK_UPDATE_STATUS_ACTION,
        status: QUESTION_STATUS_VALUES.has(normalizedStatus) ? normalizedStatus : '',
        updates: normalizedUpdates,
        totalTargets: Number.parseInt(payload?.totalTargets, 10) || normalizedUpdates.length,
    };
};

// Chuẩn hóa payload xóa câu hỏi hàng loạt để staging/apply/rollback dùng chung một định dạng.
export const parseQuestionBulkDeletePayload = (payload = {}) => {
    const action = sanitizeId(payload?.action);
    const hasLegacyBulkShape = (
        Array.isArray(payload?.deletes)
        || Array.isArray(payload?.items)
        || Array.isArray(payload?.sourceQuestionIds)
    );
    if (action && action !== QUESTION_BULK_DELETE_ACTION) return null;
    if (!action && !hasLegacyBulkShape) return null;

    const normalizedDeletes = [];
    const seenQuestionIds = new Set();
    const deletes = Array.isArray(payload?.deletes) ? payload.deletes : [];
    const snapshotItems = Array.isArray(payload?.items) ? payload.items : [];
    const fallbackQuestionIds = normalizeIdList(
        Array.isArray(payload?.sourceQuestionIds) ? payload.sourceQuestionIds : [],
        sanitizeId
    );
    const mergedDeletes = deletes.length > 0
        ? deletes
        : (
            snapshotItems.length > 0
                ? snapshotItems.map((item) => ({
                    questionId: sanitizeId(item?.questionId || item?.id),
                    category: sanitizeId(item?.category),
                    contentFingerprint: normalizeQuestionContent(
                        item?.contentFingerprint || item?.content || ''
                    ).toLowerCase(),
                }))
                : fallbackQuestionIds.map((questionId) => ({ questionId }))
        );

    for (const item of mergedDeletes) {
        const questionId = sanitizeId(item?.questionId || item?.id);
        if (!questionId || seenQuestionIds.has(questionId)) continue;
        seenQuestionIds.add(questionId);

        normalizedDeletes.push({
            questionId,
            category: sanitizeId(item?.category),
            // Dùng fingerprint nhẹ để fallback map id khi test/prod lệch id.
            contentFingerprint: normalizeQuestionContent(
                item?.contentFingerprint || item?.content || ''
            ).toLowerCase(),
        });
    }

    const parsedTopicNumber = Number.parseInt(payload?.topicNumber, 10);
    return {
        // Giữ action chuẩn để các tầng staging/apply/rollback nhận diện nhất quán.
        action: QUESTION_BULK_DELETE_ACTION,
        topicNumber: Number.isInteger(parsedTopicNumber) ? parsedTopicNumber : null,
        deletes: normalizedDeletes,
        totalTargets: Number.parseInt(payload?.totalTargets, 10) || normalizedDeletes.length,
    };
};

// Chuẩn hóa payload đồng bộ snapshot câu hỏi vào examhistories để staging/apply/rollback dùng chung.
export const parseQuestionSyncExamHistoryPayload = (payload = {}) => {
    const action = sanitizeId(payload?.action);
    if (action && action !== QUESTION_SYNC_EXAM_HISTORY_ACTION) return null;
    if (!action) return null;

    return {
        action: QUESTION_SYNC_EXAM_HISTORY_ACTION,
        questionId: sanitizeId(payload?.questionId),
        category: sanitizeId(payload?.category),
    };
};

// Chuẩn hóa payload cập nhật trạng thái bộ đề hàng loạt để staging/apply/rollback dùng chung.
export const parseExamBulkUpdateStatusPayload = (payload = {}) => {
    const action = sanitizeId(payload?.action);
    const hasLegacyBulkShape = (
        Array.isArray(payload?.updates)
        || Array.isArray(payload?.items)
        || Array.isArray(payload?.sourceExamIds)
    );
    if (action && action !== EXAM_BULK_UPDATE_STATUS_ACTION) return null;
    if (!action && !hasLegacyBulkShape) return null;

    const normalizedUpdates = [];
    const seenExamIds = new Set();
    const updates = Array.isArray(payload?.updates) ? payload.updates : [];
    const snapshotItems = Array.isArray(payload?.items) ? payload.items : [];
    const fallbackExamIds = normalizeIdList(
        Array.isArray(payload?.sourceExamIds) ? payload.sourceExamIds : [],
        sanitizeId
    );
    const mergedUpdates = updates.length > 0
        ? updates
        : (
            snapshotItems.length > 0
                ? snapshotItems.map((item) => ({
                    examId: sanitizeId(item?.examId || item?.id),
                    category: sanitizeId(item?.category),
                    type: sanitizeId(item?.type),
                    name: sanitizeText(item?.name),
                    nameFingerprint: normalizeQuestionContent(
                        item?.nameFingerprint || item?.name || ''
                    ).toLowerCase(),
                    currentStatus: sanitizeId(item?.currentStatus || item?.status),
                }))
                : fallbackExamIds.map((examId) => ({ examId }))
        );

    for (const item of mergedUpdates) {
        const examId = sanitizeId(item?.examId || item?.id);
        if (!examId || seenExamIds.has(examId)) continue;
        seenExamIds.add(examId);

        normalizedUpdates.push({
            examId,
            category: sanitizeId(item?.category),
            type: sanitizeId(item?.type),
            name: sanitizeText(item?.name),
            // Dùng fingerprint tên để hỗ trợ map khi id test/prod lệch nhau.
            nameFingerprint: normalizeQuestionContent(
                item?.nameFingerprint || item?.name || ''
            ).toLowerCase(),
            currentStatus: sanitizeId(item?.currentStatus || item?.status),
        });
    }

    const normalizedStatus = sanitizeId(payload?.status);
    return {
        action: EXAM_BULK_UPDATE_STATUS_ACTION,
        status: EXAM_STATUS_VALUES.has(normalizedStatus) ? normalizedStatus : '',
        updates: normalizedUpdates,
        totalTargets: Number.parseInt(payload?.totalTargets, 10) || normalizedUpdates.length,
    };
};

// Luồng hiển thị/dò thay đổi: bỏ phần tử không hợp lệ và tự loại trùng ID.
export const normalizeAnnouncementPriorityUpdatesLoose = (updates = []) => {
    if (!Array.isArray(updates) || updates.length === 0) return [];

    const normalized = [];
    const idSet = new Set();
    for (const item of updates) {
        const id = sanitizeId(item?.id);
        const parsedPriority = Number.parseInt(item?.priority, 10);
        if (!id || !Number.isInteger(parsedPriority) || parsedPriority < 1) continue;
        if (idSet.has(id)) continue;
        idSet.add(id);
        normalized.push({ id, priority: parsedPriority });
    }

    return normalized;
};

// Luồng staging: dữ liệu reorder phải chặt chẽ, sai định dạng thì trả lỗi để ngăn request sai.
export const normalizeAnnouncementPriorityUpdatesStrict = (updates = []) => {
    if (!Array.isArray(updates) || updates.length === 0) {
        const error = new Error('Danh sách cập nhật thứ tự thông báo không hợp lệ.');
        error.status = 400;
        throw error;
    }

    const normalized = updates.map((item) => {
        const id = sanitizeId(item?.id);
        const parsedPriority = Number.parseInt(item?.priority, 10);
        if (!id || !Number.isInteger(parsedPriority) || parsedPriority < 1) {
            const error = new Error('Mỗi phần tử phải có id và priority >= 1.');
            error.status = 400;
            throw error;
        }
        return { id, priority: parsedPriority };
    });

    const idSet = new Set();
    for (const item of normalized) {
        if (idSet.has(item.id)) {
            const error = new Error('Danh sách cập nhật thứ tự đang có id trùng lặp.');
            error.status = 400;
            throw error;
        }
        idSet.add(item.id);
    }

    return normalized;
};

export const parseLessonOrder = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const parsed = Number.parseInt(value, 10);
    if (!Number.isInteger(parsed)) return null;
    return parsed;
};

export default {
    DICTIONARY_BULK_AUTO_ANNOTATE_ACTION,
    EXAM_TYPES,
    sanitizeId,
    sanitizeText,
    sanitizePayloadObject,
    normalizeIdList,
    normalizeDictionaryTerm,
    normalizeDictionaryDefinition,
    normalizeTopicName,
    normalizeLessonName,
    normalizeBannerTitle,
    normalizeVideoAdTitle,
    normalizeExamName,
    normalizeExamType,
    normalizeExamTime,
    normalizeExamQuestions,
    normalizeQuestionPayloadForSave,
    normalizeEssayPayloadForSave,
    normalizeAnnouncementDate,
    normalizeBoolean,
    ensureDateRangeValid,
    isDifferentDate,
    createFlexibleRegex,
    sanitizeMultipleChoiceOptionsForCompare,
    parseDictionaryBulkAutoAnnotatePayload,
    QUESTION_BULK_UPDATE_TOPIC_ACTION,
    QUESTION_BULK_UPDATE_STATUS_ACTION,
    QUESTION_BULK_DELETE_ACTION,
    QUESTION_SYNC_EXAM_HISTORY_ACTION,
    EXAM_BULK_UPDATE_STATUS_ACTION,
    parseQuestionBulkUpdateTopicPayload,
    parseQuestionBulkUpdateStatusPayload,
    parseQuestionBulkDeletePayload,
    parseQuestionSyncExamHistoryPayload,
    parseExamBulkUpdateStatusPayload,
    normalizeAnnouncementPriorityUpdatesLoose,
    normalizeAnnouncementPriorityUpdatesStrict,
    parseLessonOrder,
};
