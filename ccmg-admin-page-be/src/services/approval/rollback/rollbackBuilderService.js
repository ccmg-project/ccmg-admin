import { decodeTextWithAnnotationMarkup } from '../../../utils/annotationMarkup.js';
import {
    buildStoredEssayPayloadWithMarkup,
    buildStoredQuestionPayloadWithMarkup,
} from '../../../utils/questionAnnotationStorage.js';
import { normalizeHtmlContent } from '../../../utils/textSanitizer.js';
import {
    ensureDateRangeValid,
    normalizeAnnouncementDate,
    normalizeBannerTitle,
    normalizeDictionaryDefinition,
    normalizeDictionaryTerm,
    normalizeExamName,
    normalizeExamQuestions,
    normalizeExamTime,
    normalizeExamType,
    normalizeLessonName,
    parseLessonOrder,
    sanitizeId,
    sanitizeText,
    normalizeTopicName,
    normalizeVideoAdTitle,
} from '../core/sharedService.js';
import { extractS3KeyFromUrl } from '../../storage/s3StorageService.js';

const normalizeAnnotationItems = (annotations = []) => (
    Array.isArray(annotations)
        ? annotations
            .map((item) => ({
                term: sanitizeText(item?.term),
                dictionaryId: sanitizeId(item?.dictionaryId),
                startIndex: Number.isInteger(item?.startIndex) ? item.startIndex : null,
                endIndex: Number.isInteger(item?.endIndex) ? item.endIndex : null,
                field: sanitizeId(item?.field),
                optionIndex: Number.isInteger(item?.optionIndex) ? item.optionIndex : null,
            }))
            .filter((item) => (
                item.term
                && item.dictionaryId
                && Number.isInteger(item.startIndex)
                && Number.isInteger(item.endIndex)
                && item.field
            ))
        : []
);

// Chuẩn hóa thời gian từ snapshot để dùng lại khi rollback.
export const parseSnapshotDate = (value) => {
    if (!value) return null;
    const parsed = value instanceof Date ? value : new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
};

// Gắn lại updatedAt cũ từ snapshot để mốc thời gian rollback phản ánh đúng dữ liệu trước thay đổi.
export const attachRollbackUpdatedAtFromSnapshot = (snapshot = {}, updateData = {}) => {
    const snapshotUpdatedAt = parseSnapshotDate(snapshot?.updatedAt);
    if (!snapshotUpdatedAt) return updateData;
    return {
        ...updateData,
        updatedAt: snapshotUpdatedAt,
    };
};

export const buildRollbackQuestionUpdateData = (snapshot = {}, fallbackCategory = '') => {
    if (!Array.isArray(snapshot?.annotations)) {
        const error = new Error('Không thể rollback question vì snapshot thiếu danh sách chú thích.');
        error.status = 409;
        throw error;
    }

    const content = decodeTextWithAnnotationMarkup(snapshot?.content || '').text;
    const explanation = decodeTextWithAnnotationMarkup(snapshot?.explanation || '').text;
    const options = Array.isArray(snapshot?.options)
        ? snapshot.options.map((option, index) => ({
            // Giữ _id đáp án để rollback không tạo subdocument mới và không làm lệch audioKey.
            ...(sanitizeId(option?._id || option?.id) ? { _id: sanitizeId(option?._id || option?.id) } : {}),
            key: sanitizeId(option?.key || String.fromCharCode(65 + index)).toUpperCase(),
            text: decodeTextWithAnnotationMarkup(option?.text || '').text,
            isCorrect: Boolean(option?.isCorrect),
            // Khôi phục audioKey theo từng đáp án để rollback không làm mất voice đã có.
            audioKey: sanitizeId(option?.audioKey) || extractS3KeyFromUrl(option?.voiceUrl),
        }))
        : [];
    const annotations = normalizeAnnotationItems(snapshot?.annotations || []);
    const storedPayload = buildStoredQuestionPayloadWithMarkup({
        content,
        explanation,
        options,
        annotations,
    });

    const updateData = {
        category: sanitizeId(snapshot?.category || fallbackCategory),
        topicNumber: Number.isInteger(snapshot?.topicNumber) ? snapshot.topicNumber : null,
        status: sanitizeId(snapshot?.status) || 'active',
        content,
        explanation,
        options,
        annotations,
        isLawUpdating: Boolean(snapshot?.isLawUpdating),
        isPriority: Boolean(snapshot?.isPriority),
        youtubeUrl: sanitizeId(snapshot?.youtubeUrl),
        // Tương thích snapshot cũ chưa có audioKey: suy ra key từ voiceUrl nếu tồn tại.
        audioKey: sanitizeId(snapshot?.audioKey) || extractS3KeyFromUrl(snapshot?.voiceUrl),
    };
    if (!updateData.category) {
        const error = new Error('Không thể rollback question vì thiếu category hợp lệ.');
        error.status = 400;
        throw error;
    }

    if (snapshot?.lastEditedBy && typeof snapshot.lastEditedBy === 'object') {
        updateData.lastEditedBy = {
            id: sanitizeId(snapshot.lastEditedBy.id),
            username: sanitizeId(snapshot.lastEditedBy.username),
            displayName: sanitizeId(snapshot.lastEditedBy.displayName),
        };
    }

    return attachRollbackUpdatedAtFromSnapshot(snapshot, {
        ...updateData,
        ...storedPayload,
    });
};

export const buildRollbackEssayUpdateData = (snapshot = {}, fallbackCategory = '') => {
    if (!Array.isArray(snapshot?.annotations)) {
        const error = new Error('Không thể rollback tự luận vì snapshot thiếu danh sách chú thích.');
        error.status = 409;
        throw error;
    }

    const content = decodeTextWithAnnotationMarkup(snapshot?.content || '').text;
    const annotations = normalizeAnnotationItems(snapshot?.annotations || []);
    const storedPayload = buildStoredEssayPayloadWithMarkup({
        content,
        annotations,
    });

    const updateData = {
        category: sanitizeId(snapshot?.category || fallbackCategory),
        topicNumber: Number.isInteger(snapshot?.topicNumber) ? snapshot.topicNumber : null,
        content,
        annotations,
        keywords: Array.isArray(snapshot?.keywords)
            ? snapshot.keywords.map((item) => sanitizeText(item)).filter(Boolean)
            : [],
        isLawUpdating: Boolean(snapshot?.isLawUpdating),
        isPriority: Boolean(snapshot?.isPriority),
        isVerified: Boolean(snapshot?.isVerified),
    };
    if (!updateData.category) {
        const error = new Error('Không thể rollback tự luận vì thiếu category hợp lệ.');
        error.status = 400;
        throw error;
    }

    if (snapshot?.lastEditedBy && typeof snapshot.lastEditedBy === 'object') {
        updateData.lastEditedBy = {
            id: sanitizeId(snapshot.lastEditedBy.id),
            username: sanitizeId(snapshot.lastEditedBy.username),
            displayName: sanitizeId(snapshot.lastEditedBy.displayName),
        };
    }

    return attachRollbackUpdatedAtFromSnapshot(snapshot, {
        ...updateData,
        ...storedPayload,
    });
};

export const buildRollbackDictionaryUpdateData = (snapshot = {}) => {
    const term = normalizeDictionaryTerm(snapshot?.term);
    const definition = normalizeDictionaryDefinition(snapshot?.definition);
    const autoAnnotateEnabled = Boolean(snapshot?.autoAnnotateEnabled);

    if (!term) {
        const error = new Error('Không thể rollback vì thiếu thuật ngữ trong dữ liệu trước thay đổi.');
        error.status = 400;
        throw error;
    }
    if (!definition) {
        const error = new Error('Không thể rollback vì thiếu định nghĩa trong dữ liệu trước thay đổi.');
        error.status = 400;
        throw error;
    }

    return attachRollbackUpdatedAtFromSnapshot(snapshot, {
        term,
        definition,
        autoAnnotateEnabled,
    });
};

export const buildRollbackTopicUpdateData = (snapshot = {}, fallbackCategory = '') => {
    const topicName = normalizeTopicName(snapshot?.topicName);
    const category = sanitizeId(snapshot?.category || fallbackCategory);
    if (!topicName) {
        const error = new Error('Không thể rollback chủ đề vì thiếu tên chủ đề trong dữ liệu trước thay đổi.');
        error.status = 400;
        throw error;
    }
    if (!category) {
        const error = new Error('Không thể rollback chủ đề vì thiếu category hợp lệ.');
        error.status = 400;
        throw error;
    }

    return attachRollbackUpdatedAtFromSnapshot(snapshot, {
        topicName,
        category,
        description: snapshot?.description || '',
    });
};

// Dựng payload rollback bài học và kiểm tra các trường bắt buộc trước khi cập nhật dữ liệu test.
export const buildRollbackLessonUpdateData = (
    snapshot = {},
    fallbackCategory = '',
    parseLessonOrderFn = parseLessonOrder
) => {
    const lessonName = normalizeLessonName(snapshot?.lessonName);
    const topicId = sanitizeId(snapshot?.topicId);
    const category = sanitizeId(snapshot?.category || fallbackCategory);
    const order = parseLessonOrderFn(snapshot?.order);

    if (!lessonName) {
        const error = new Error('Không thể rollback bài học vì thiếu tên bài học trong dữ liệu trước thay đổi.');
        error.status = 400;
        throw error;
    }
    if (!topicId) {
        const error = new Error('Không thể rollback bài học vì thiếu topicId trong dữ liệu trước thay đổi.');
        error.status = 400;
        throw error;
    }
    if (!category) {
        const error = new Error('Không thể rollback bài học vì thiếu category hợp lệ.');
        error.status = 400;
        throw error;
    }
    if (order === null) {
        const error = new Error('Không thể rollback bài học vì thiếu thứ tự hợp lệ.');
        error.status = 400;
        throw error;
    }

    return attachRollbackUpdatedAtFromSnapshot(snapshot, {
        lessonName,
        order,
        topicId,
        category,
        description: snapshot?.description || '',
        content: normalizeHtmlContent(snapshot?.content || ''),
        imageUrl: snapshot?.imageUrl || '',
    });
};

export const buildRollbackAnnouncementUpdateData = (snapshot = {}) => {
    const title = sanitizeText(snapshot?.title).replace(/\s+/g, ' ');
    const targetUrl = sanitizeText(snapshot?.targetUrl);
    if (!title) {
        const error = new Error('Không thể rollback thông báo vì thiếu tiêu đề trong snapshot.');
        error.status = 400;
        throw error;
    }
    if (!targetUrl) {
        const error = new Error('Không thể rollback thông báo vì thiếu targetUrl trong snapshot.');
        error.status = 400;
        throw error;
    }

    const rawOrder = Number.parseInt(snapshot?.order, 10);
    const order = Number.isInteger(rawOrder) && rawOrder >= 0 ? rawOrder : 0;
    const rawStatus = sanitizeId(snapshot?.status).toLowerCase();
    const status = ['active', 'inactive'].includes(rawStatus) ? rawStatus : 'inactive';

    return attachRollbackUpdatedAtFromSnapshot(snapshot, {
        title,
        targetUrl,
        type: sanitizeText(snapshot?.type) || 'info',
        status,
        order,
        startDate: normalizeAnnouncementDate(snapshot?.startDate, new Date()),
        endDate: normalizeAnnouncementDate(snapshot?.endDate, null),
        autoStartExecutedAt: normalizeAnnouncementDate(snapshot?.autoStartExecutedAt, null),
        autoEndExecutedAt: normalizeAnnouncementDate(snapshot?.autoEndExecutedAt, null),
    });
};

export const buildRollbackBannerUpdateData = (snapshot = {}) => {
    const title = normalizeBannerTitle(snapshot?.title);
    const imageUrl = sanitizeId(snapshot?.imageUrl).trim();
    const linkUrl = sanitizeId(snapshot?.linkUrl).trim();
    if (!title) {
        const error = new Error('Không thể rollback banner vì thiếu tiêu đề trong snapshot.');
        error.status = 400;
        throw error;
    }
    if (!imageUrl) {
        const error = new Error('Không thể rollback banner vì thiếu imageUrl trong snapshot.');
        error.status = 400;
        throw error;
    }
    if (!linkUrl) {
        const error = new Error('Không thể rollback banner vì thiếu linkUrl trong snapshot.');
        error.status = 400;
        throw error;
    }

    const startDate = normalizeAnnouncementDate(snapshot?.startDate, new Date());
    const endDate = normalizeAnnouncementDate(snapshot?.endDate, null);
    ensureDateRangeValid(startDate, endDate, 'banner');

    const rawOrder = Number.parseInt(snapshot?.order, 10);
    const order = Number.isInteger(rawOrder) && rawOrder >= 0 ? rawOrder : 0;
    const rawStatus = sanitizeId(snapshot?.status).toLowerCase();
    const status = ['active', 'inactive'].includes(rawStatus) ? rawStatus : 'inactive';
    const rawPosition = sanitizeId(snapshot?.position).toUpperCase();
    const position = ['HOME', 'COURSE_HUB', 'EXAM_HUB', 'POPUP'].includes(rawPosition)
        ? rawPosition
        : 'HOME';

    return attachRollbackUpdatedAtFromSnapshot(snapshot, {
        title,
        description: sanitizeId(snapshot?.description),
        imageUrl,
        linkUrl,
        status,
        order,
        position,
        startDate,
        endDate,
        autoStartExecutedAt: normalizeAnnouncementDate(snapshot?.autoStartExecutedAt, null),
        autoEndExecutedAt: normalizeAnnouncementDate(snapshot?.autoEndExecutedAt, null),
    });
};

export const buildRollbackVideoAdUpdateData = (snapshot = {}) => {
    const title = normalizeVideoAdTitle(snapshot?.title);
    const videoUrl = sanitizeId(snapshot?.videoUrl).trim();
    const linkUrl = sanitizeId(snapshot?.linkUrl).trim();
    if (!title) {
        const error = new Error('Không thể rollback video ads vì thiếu tiêu đề trong snapshot.');
        error.status = 400;
        throw error;
    }
    if (!videoUrl) {
        const error = new Error('Không thể rollback video ads vì thiếu videoUrl trong snapshot.');
        error.status = 400;
        throw error;
    }
    if (!linkUrl) {
        const error = new Error('Không thể rollback video ads vì thiếu linkUrl trong snapshot.');
        error.status = 400;
        throw error;
    }

    const startDate = normalizeAnnouncementDate(snapshot?.startDate, new Date());
    const endDate = normalizeAnnouncementDate(snapshot?.endDate, null);
    ensureDateRangeValid(startDate, endDate, 'video ads');

    const rawOrder = Number.parseInt(snapshot?.order, 10);
    const order = Number.isInteger(rawOrder) && rawOrder >= 0 ? rawOrder : 0;
    const rawStatus = sanitizeId(snapshot?.status).toLowerCase();
    const status = ['active', 'inactive'].includes(rawStatus) ? rawStatus : 'inactive';
    const rawPosition = sanitizeId(snapshot?.position).toUpperCase();
    const position = ['HOME', 'COURSE_HUB', 'EXAM_HUB', 'POPUP'].includes(rawPosition)
        ? rawPosition
        : 'HOME';

    return attachRollbackUpdatedAtFromSnapshot(snapshot, {
        title,
        description: sanitizeId(snapshot?.description),
        videoUrl,
        linkUrl,
        status,
        order,
        position,
        startDate,
        endDate,
        autoStartExecutedAt: normalizeAnnouncementDate(snapshot?.autoStartExecutedAt, null),
        autoEndExecutedAt: normalizeAnnouncementDate(snapshot?.autoEndExecutedAt, null),
    });
};

export const buildRollbackExamUpdateData = (snapshot = {}, fallbackCategory = '') => {
    const category = sanitizeId(snapshot?.category || fallbackCategory);
    const examName = normalizeExamName(snapshot?.name);
    const examType = normalizeExamType(snapshot?.type, 'multiple-choice');
    const examTime = normalizeExamTime(snapshot?.time, 7200);
    const examStatus = sanitizeId(snapshot?.status) || 'active';
    const questions = normalizeExamQuestions(snapshot?.questions || []);

    if (!category) {
        const error = new Error('Không thể rollback bộ đề vì thiếu category trong dữ liệu trước thay đổi.');
        error.status = 400;
        throw error;
    }
    if (!examName) {
        const error = new Error('Không thể rollback bộ đề vì thiếu tên bộ đề trong dữ liệu trước thay đổi.');
        error.status = 400;
        throw error;
    }

    return attachRollbackUpdatedAtFromSnapshot(snapshot, {
        name: examName,
        category,
        type: examType,
        time: examTime,
        status: examStatus,
        questions: questions.map((item) => ({
            order: item.order,
            questionId: item.questionId,
        })),
    });
};

export const ensureRollbackSnapshot = (requestDoc) => {
    const beforeSnapshot = requestDoc?.preview?.before;
    if (beforeSnapshot && typeof beforeSnapshot === 'object') return beforeSnapshot;
    const error = new Error('Thiếu dữ liệu snapshot trước thay đổi để rollback.');
    error.status = 409;
    throw error;
};

export default {
    parseSnapshotDate,
    attachRollbackUpdatedAtFromSnapshot,
    buildRollbackQuestionUpdateData,
    buildRollbackEssayUpdateData,
    buildRollbackDictionaryUpdateData,
    buildRollbackTopicUpdateData,
    buildRollbackLessonUpdateData,
    buildRollbackAnnouncementUpdateData,
    buildRollbackBannerUpdateData,
    buildRollbackVideoAdUpdateData,
    buildRollbackExamUpdateData,
    ensureRollbackSnapshot,
};
