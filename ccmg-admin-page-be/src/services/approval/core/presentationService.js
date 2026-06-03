import {
    CHANGE_MODULE,
    CHANGE_OPERATION,
} from '../../../models/ChangeRequest.js';
import {
    normalizeAnnouncementOrderUpdatesLoose,
    normalizeExamType,
    parseExamBulkUpdateStatusPayload,
    parseDictionaryBulkAutoAnnotatePayload,
    parseQuestionBulkDeletePayload,
    parseQuestionBulkUpdateStatusPayload,
    parseQuestionBulkUpdateTopicPayload,
    parseQuestionSyncExamHistoryPayload,
    sanitizeId,
    sanitizePayloadObject,
} from './sharedService.js';
import { decodeTextWithAnnotationMarkup } from '../../../utils/annotationMarkup.js';
import { extractS3KeyFromUrl } from '../../storage/s3StorageService.js';

const MODULE_LABELS = {
    [CHANGE_MODULE.QUESTION]: 'câu hỏi',
    [CHANGE_MODULE.ESSAY]: 'tự luận',
    [CHANGE_MODULE.EXAM]: 'bộ đề',
    [CHANGE_MODULE.DICTIONARY]: 'từ điển',
    [CHANGE_MODULE.TOPIC]: 'chủ đề',
    [CHANGE_MODULE.LESSON]: 'bài học',
    [CHANGE_MODULE.ANNOUNCEMENT]: 'thông báo',
    [CHANGE_MODULE.BANNER]: 'banner quảng cáo',
    [CHANGE_MODULE.VIDEO_AD]: 'video quảng cáo',
};

const OPERATION_LABELS = {
    [CHANGE_OPERATION.CREATE]: 'Tạo mới',
    [CHANGE_OPERATION.UPDATE]: 'Cập nhật',
    [CHANGE_OPERATION.DELETE]: 'Xóa',
};

const toShortText = (value, maxLength = 96) => {
    const text = sanitizeId(value).replace(/\s+/g, ' ').trim();
    if (!text) return '';
    return text.length > maxLength ? `${text.slice(0, maxLength - 3)}...` : text;
};

const toPlainClone = (value) => {
    if (value === null || value === undefined) return null;
    try {
        return JSON.parse(JSON.stringify(value));
    } catch {
        return null;
    }
};

export const mapDictionaryDoc = (doc) => {
    if (!doc) return null;
    return {
        id: sanitizeId(doc.id || doc._id),
        term: doc.term || '',
        definition: doc.definition || '',
        autoAnnotateEnabled: Boolean(doc.autoAnnotateEnabled),
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
    };
};

export const mapDictionaryAutoAnnotateSnapshotItem = (doc) => {
    if (!doc) return null;
    return {
        id: sanitizeId(doc.id || doc._id),
        term: doc.term || '',
        autoAnnotateEnabled: Boolean(doc.autoAnnotateEnabled),
        updatedAt: doc.updatedAt || null,
    };
};

export const mapQuestionDoc = (doc) => {
    if (!doc) return null;
    const plainDoc = typeof doc.toObject === 'function' ? doc.toObject() : doc;

    return {
        id: sanitizeId(plainDoc.id || plainDoc._id),
        category: sanitizeId(plainDoc.category),
        topicNumber: Number.isInteger(plainDoc.topicNumber) ? plainDoc.topicNumber : null,
        status: sanitizeId(plainDoc.status) || 'active',
        content: decodeTextWithAnnotationMarkup(plainDoc.content || '').text,
        options: Array.isArray(plainDoc.options)
            ? plainDoc.options.map((option, index) => ({
                // Giữ _id đáp án để rollback khôi phục đúng subdocument và audio key liên quan.
                _id: sanitizeId(option?._id || option?.id),
                key: sanitizeId(option?.key || String.fromCharCode(65 + index)).toUpperCase(),
                text: decodeTextWithAnnotationMarkup(option?.text || '').text,
                isCorrect: Boolean(option?.isCorrect),
                // Giữ audioKey của từng đáp án trong preview để rollback và hiển thị không mất voice.
                audioKey: sanitizeId(option?.audioKey) || extractS3KeyFromUrl(option?.voiceUrl),
            }))
            : [],
        explanation: decodeTextWithAnnotationMarkup(plainDoc.explanation || '').text,
        annotations: Array.isArray(plainDoc.annotations)
            ? plainDoc.annotations.map((item) => ({
                term: sanitizeId(item?.term),
                dictionaryId: sanitizeId(item?.dictionaryId),
                startIndex: Number.isInteger(item?.startIndex) ? item.startIndex : null,
                endIndex: Number.isInteger(item?.endIndex) ? item.endIndex : null,
                field: sanitizeId(item?.field),
                optionIndex: Number.isInteger(item?.optionIndex) ? item.optionIndex : null,
            }))
            : [],
        isLawUpdating: Boolean(plainDoc.isLawUpdating),
        isPriority: Boolean(plainDoc.isPriority),
        youtubeUrl: sanitizeId(plainDoc.youtubeUrl),
        // Tương thích dữ liệu cũ còn lưu voiceUrl: ưu tiên audioKey, fallback suy ra từ URL cũ.
        audioKey: sanitizeId(plainDoc.audioKey) || extractS3KeyFromUrl(plainDoc.voiceUrl),
        lastEditedBy: plainDoc.lastEditedBy
            ? {
                id: sanitizeId(plainDoc.lastEditedBy.id),
                username: sanitizeId(plainDoc.lastEditedBy.username),
                displayName: sanitizeId(plainDoc.lastEditedBy.displayName),
            }
            : null,
        createdAt: plainDoc.createdAt || null,
        updatedAt: plainDoc.updatedAt || null,
    };
};

export const mapEssayDoc = (doc) => {
    if (!doc) return null;
    const plainDoc = typeof doc.toObject === 'function' ? doc.toObject() : doc;

    return {
        id: sanitizeId(plainDoc.id || plainDoc._id),
        category: sanitizeId(plainDoc.category),
        topicNumber: Number.isInteger(plainDoc.topicNumber) ? plainDoc.topicNumber : null,
        content: decodeTextWithAnnotationMarkup(plainDoc.content || '').text,
        annotations: Array.isArray(plainDoc.annotations)
            ? plainDoc.annotations.map((item) => ({
                term: sanitizeId(item?.term),
                dictionaryId: sanitizeId(item?.dictionaryId),
                startIndex: Number.isInteger(item?.startIndex) ? item.startIndex : null,
                endIndex: Number.isInteger(item?.endIndex) ? item.endIndex : null,
                field: sanitizeId(item?.field),
                optionIndex: Number.isInteger(item?.optionIndex) ? item.optionIndex : null,
            }))
            : [],
        keywords: Array.isArray(plainDoc.keywords)
            ? plainDoc.keywords.map((item) => sanitizeId(item)).filter(Boolean)
            : [],
        isLawUpdating: Boolean(plainDoc.isLawUpdating),
        isPriority: Boolean(plainDoc.isPriority),
        isVerified: Boolean(plainDoc.isVerified),
        lastEditedBy: plainDoc.lastEditedBy
            ? {
                id: sanitizeId(plainDoc.lastEditedBy.id),
                username: sanitizeId(plainDoc.lastEditedBy.username),
                displayName: sanitizeId(plainDoc.lastEditedBy.displayName),
            }
            : null,
        createdAt: plainDoc.createdAt || null,
        updatedAt: plainDoc.updatedAt || null,
    };
};

export const mapTopicDoc = (doc) => {
    if (!doc) return null;
    const plainDoc = typeof doc.toObject === 'function' ? doc.toObject() : doc;
    return {
        id: sanitizeId(plainDoc.id || plainDoc._id),
        topicName: sanitizeId(plainDoc.topicName),
        category: sanitizeId(plainDoc.category),
        description: sanitizeId(plainDoc.description),
        createdAt: plainDoc.createdAt || null,
        updatedAt: plainDoc.updatedAt || null,
    };
};

export const mapLessonDoc = (doc) => {
    if (!doc) return null;
    const plainDoc = typeof doc.toObject === 'function' ? doc.toObject() : doc;
    return {
        id: sanitizeId(plainDoc.id || plainDoc._id),
        lessonName: sanitizeId(plainDoc.lessonName),
        order: Number.isInteger(plainDoc.order) ? plainDoc.order : null,
        topicId: sanitizeId(plainDoc.topicId),
        category: sanitizeId(plainDoc.category),
        description: sanitizeId(plainDoc.description),
        content: sanitizeId(plainDoc.content),
        imageUrl: sanitizeId(plainDoc.imageUrl),
        createdAt: plainDoc.createdAt || null,
        updatedAt: plainDoc.updatedAt || null,
    };
};

export const mapAnnouncementDoc = (doc) => {
    if (!doc) return null;
    const plainDoc = typeof doc.toObject === 'function' ? doc.toObject() : doc;
    const status = sanitizeId(plainDoc.status).toLowerCase();
    const parsedOrder = Number.parseInt(plainDoc.order, 10);
    const order = Number.isInteger(parsedOrder) ? parsedOrder : null;
    return {
        id: sanitizeId(plainDoc.id || plainDoc._id),
        title: sanitizeId(plainDoc.title),
        targetUrl: sanitizeId(plainDoc.targetUrl),
        type: sanitizeId(plainDoc.type),
        status,
        order,
        startDate: plainDoc.startDate || null,
        endDate: plainDoc.endDate || null,
        autoStartExecutedAt: plainDoc.autoStartExecutedAt || null,
        autoEndExecutedAt: plainDoc.autoEndExecutedAt || null,
        createdAt: plainDoc.createdAt || null,
        updatedAt: plainDoc.updatedAt || null,
    };
};

export const mapBannerDoc = (doc) => {
    if (!doc) return null;
    const plainDoc = typeof doc.toObject === 'function' ? doc.toObject() : doc;
    const status = sanitizeId(plainDoc.status).toLowerCase();
    const parsedOrder = Number.parseInt(plainDoc.order, 10);
    const order = Number.isInteger(parsedOrder) ? parsedOrder : null;
    const position = sanitizeId(plainDoc.position).toUpperCase() || 'HOME';
    return {
        id: sanitizeId(plainDoc.id || plainDoc._id),
        title: sanitizeId(plainDoc.title),
        description: sanitizeId(plainDoc.description),
        imageUrl: sanitizeId(plainDoc.imageUrl),
        linkUrl: sanitizeId(plainDoc.linkUrl),
        status,
        order,
        position,
        startDate: plainDoc.startDate || null,
        endDate: plainDoc.endDate || null,
        autoStartExecutedAt: plainDoc.autoStartExecutedAt || null,
        autoEndExecutedAt: plainDoc.autoEndExecutedAt || null,
        createdAt: plainDoc.createdAt || null,
        updatedAt: plainDoc.updatedAt || null,
    };
};

export const mapVideoAdDoc = (doc) => {
    if (!doc) return null;
    const plainDoc = typeof doc.toObject === 'function' ? doc.toObject() : doc;
    const status = sanitizeId(plainDoc.status).toLowerCase();
    const parsedOrder = Number.parseInt(plainDoc.order, 10);
    const order = Number.isInteger(parsedOrder) ? parsedOrder : null;
    const position = sanitizeId(plainDoc.position).toUpperCase() || 'HOME';
    return {
        id: sanitizeId(plainDoc.id || plainDoc._id),
        title: sanitizeId(plainDoc.title),
        description: sanitizeId(plainDoc.description),
        videoUrl: sanitizeId(plainDoc.videoUrl),
        linkUrl: sanitizeId(plainDoc.linkUrl),
        status,
        order,
        position,
        startDate: plainDoc.startDate || null,
        endDate: plainDoc.endDate || null,
        autoStartExecutedAt: plainDoc.autoStartExecutedAt || null,
        autoEndExecutedAt: plainDoc.autoEndExecutedAt || null,
        createdAt: plainDoc.createdAt || null,
        updatedAt: plainDoc.updatedAt || null,
    };
};

export const mapExamDoc = (doc) => {
    if (!doc) return null;
    const plainDoc = typeof doc.toObject === 'function' ? doc.toObject() : doc;
    const questions = Array.isArray(plainDoc.questions)
        ? plainDoc.questions.map((item, index) => ({
            order: Number.isInteger(item?.order) ? item.order : index + 1,
            questionId: sanitizeId(item?.questionId),
        }))
        : [];

    return {
        id: sanitizeId(plainDoc.id || plainDoc._id),
        name: sanitizeId(plainDoc.name),
        category: sanitizeId(plainDoc.category),
        type: normalizeExamType(plainDoc.type, 'multiple-choice'),
        time: Number.isInteger(plainDoc.time) ? plainDoc.time : null,
        status: sanitizeId(plainDoc.status) || 'active',
        questions,
        questionCount: questions.length,
        createdAt: plainDoc.createdAt || null,
        updatedAt: plainDoc.updatedAt || null,
    };
};


// Chuẩn hóa preview để giao diện hiển thị diff ổn định và tránh lỗi dữ liệu không tuần tự hóa được.
export const normalizePreview = (preview) => {
    const normalizedBefore = toPlainClone(preview?.before);
    const normalizedAfter = toPlainClone(preview?.after);
    const changedFieldsFromSource = Array.isArray(preview?.changedFields)
        ? preview.changedFields.map((item) => sanitizeId(item)).filter(Boolean)
        : [];

    const changedFields = changedFieldsFromSource.length > 0
        ? Array.from(new Set(changedFieldsFromSource))
        : (() => {
            if (!normalizedBefore || !normalizedAfter) return [];
            const keys = new Set([
                ...Object.keys(normalizedBefore),
                ...Object.keys(normalizedAfter),
            ]);
            return Array.from(keys).filter((key) => {
                const beforeValue = normalizedBefore[key] ?? null;
                const afterValue = normalizedAfter[key] ?? null;
                return JSON.stringify(beforeValue) !== JSON.stringify(afterValue);
            });
        })();

    return {
        before: normalizedBefore,
        after: normalizedAfter,
        changedFields,
    };
};

const extractTargetSnippet = (moduleName, preview, payload = {}) => {
    const afterData = preview?.after || {};
    const beforeData = preview?.before || {};
    const payloadData = sanitizePayloadObject(payload);

    if (moduleName === CHANGE_MODULE.DICTIONARY) {
        const bulkPayload = parseDictionaryBulkAutoAnnotatePayload(payloadData);
        if (bulkPayload) {
            const totalTargets = bulkPayload.totalTargets || bulkPayload.dictionaryIds.length;
            return bulkPayload.enabled
                ? `Bật tự động chú thích hàng loạt (${totalTargets} thuật ngữ)`
                : `Tắt tự động chú thích hàng loạt (${totalTargets} thuật ngữ)`;
        }

        return (
            toShortText(afterData.term, 72)
            || toShortText(beforeData.term, 72)
            || toShortText(payloadData.term, 72)
        );
    }

    if (moduleName === CHANGE_MODULE.QUESTION || moduleName === CHANGE_MODULE.ESSAY) {
        if (moduleName === CHANGE_MODULE.QUESTION) {
            const bulkPayload = parseQuestionBulkUpdateTopicPayload(payloadData);
            if (bulkPayload) {
                const totalTargets = bulkPayload.totalTargets || bulkPayload.updates.length;
                return `Cập nhật chuyên đề hàng loạt (${totalTargets} câu hỏi)`;
            }

            const bulkStatusPayload = parseQuestionBulkUpdateStatusPayload(payloadData);
            if (bulkStatusPayload) {
                const totalTargets = bulkStatusPayload.totalTargets || bulkStatusPayload.updates.length;
                const statusLabel = sanitizeId(bulkStatusPayload.status) || 'trạng thái đã chọn';
                return `Cập nhật trạng thái ${statusLabel} (${totalTargets} câu hỏi)`;
            }

            const bulkDeletePayload = parseQuestionBulkDeletePayload(payloadData);
            if (bulkDeletePayload) {
                const totalTargets = bulkDeletePayload.totalTargets || bulkDeletePayload.deletes.length;
                const topicLabelFromPayload = sanitizeId(payloadData.topicLabel);
                const topicLabel = Number.isInteger(bulkDeletePayload.topicNumber)
                    ? `chuyên đề ${bulkDeletePayload.topicNumber}`
                    : (topicLabelFromPayload || 'chuyên đề đã lọc');
                return `Xóa nhanh ${topicLabel} (${totalTargets} câu hỏi)`;
            }

            // Tương thích ngược: một số request cũ chỉ có metadata bulk trong preview.
            const syncExamHistoryPayload = parseQuestionSyncExamHistoryPayload(payloadData);
            if (syncExamHistoryPayload) {
                const matchedAnswers = Number.parseInt(
                    afterData.matchedAnswers ?? beforeData.matchedAnswers,
                    10
                ) || 0;
                return matchedAnswers > 0
                    ? `Đồng bộ dữ liệu câu hỏi trong lịch sử thi (${matchedAnswers} lượt làm bài)`
                    : 'Đồng bộ dữ liệu câu hỏi trong lịch sử thi';
            }

            const previewAction = sanitizeId(afterData.action || beforeData.action);
            if (previewAction === 'bulk_update_topic_number') {
                const totalTargets = Number.parseInt(afterData.totalTargets ?? beforeData.totalTargets, 10) || 0;
                return totalTargets > 0
                    ? `Cập nhật chuyên đề hàng loạt (${totalTargets} câu hỏi)`
                    : 'Cập nhật chuyên đề hàng loạt';
            }
            if (previewAction === 'bulk_update_status') {
                const totalTargets = Number.parseInt(afterData.totalTargets ?? beforeData.totalTargets, 10) || 0;
                const statusLabel = sanitizeId(payloadData.status || afterData.status || beforeData.status) || 'trạng thái đã chọn';
                return totalTargets > 0
                    ? `Cập nhật trạng thái ${statusLabel} (${totalTargets} câu hỏi)`
                    : `Cập nhật trạng thái ${statusLabel}`;
            }
            if (previewAction === 'bulk_delete_question') {
                const resolvedTopicNumber = Number.parseInt(
                    payloadData.topicNumber ?? afterData.topicNumber ?? beforeData.topicNumber,
                    10
                );
                const totalTargets = Number.parseInt(afterData.totalTargets ?? beforeData.totalTargets, 10) || 0;
                const topicLabelFromPayload = sanitizeId(payloadData.topicLabel);
                const topicLabel = Number.isInteger(resolvedTopicNumber)
                    ? `chuyên đề ${resolvedTopicNumber}`
                    : (topicLabelFromPayload || 'chuyên đề đã lọc');
                return totalTargets > 0
                    ? `Xóa nhanh ${topicLabel} (${totalTargets} câu hỏi)`
                    : `Xóa nhanh ${topicLabel}`;
            }
        }

        return (
            toShortText(afterData.content, 88)
            || toShortText(beforeData.content, 88)
            || toShortText(payloadData.content, 88)
        );
    }

    if (moduleName === CHANGE_MODULE.EXAM) {
        const bulkStatusPayload = parseExamBulkUpdateStatusPayload(payloadData);
        if (bulkStatusPayload) {
            const totalTargets = bulkStatusPayload.totalTargets || bulkStatusPayload.updates.length;
            const statusLabel = sanitizeId(bulkStatusPayload.status) || 'trạng thái đã chọn';
            return totalTargets > 0
                ? `Cập nhật trạng thái ${statusLabel} (${totalTargets} bộ đề)`
                : `Cập nhật trạng thái ${statusLabel}`;
        }

        const previewAction = sanitizeId(afterData.action || beforeData.action);
        if (previewAction === 'bulk_update_exam_status') {
            const totalTargets = Number.parseInt(afterData.totalTargets ?? beforeData.totalTargets, 10) || 0;
            const statusLabel = sanitizeId(payloadData.status || afterData.status || beforeData.status) || 'trạng thái đã chọn';
            return totalTargets > 0
                ? `Cập nhật trạng thái ${statusLabel} (${totalTargets} bộ đề)`
                : `Cập nhật trạng thái ${statusLabel}`;
        }

        return (
            toShortText(afterData.name, 88)
            || toShortText(beforeData.name, 88)
            || toShortText(payloadData.name, 88)
        );
    }

    if (moduleName === CHANGE_MODULE.TOPIC) {
        return (
            toShortText(afterData.topicName, 88)
            || toShortText(beforeData.topicName, 88)
            || toShortText(payloadData.topicName, 88)
        );
    }

    if (moduleName === CHANGE_MODULE.LESSON) {
        return (
            toShortText(afterData.lessonName, 88)
            || toShortText(beforeData.lessonName, 88)
            || toShortText(payloadData.lessonName, 88)
        );
    }

    if (moduleName === CHANGE_MODULE.ANNOUNCEMENT) {
        const reorderUpdates = normalizeAnnouncementOrderUpdatesLoose(payloadData.orderUpdates);
        if (reorderUpdates.length > 0) {
            return `Sắp xếp ưu tiên ${reorderUpdates.length} thông báo`;
        }
        return (
            toShortText(afterData.title, 88)
            || toShortText(beforeData.title, 88)
            || toShortText(payloadData.title, 88)
        );
    }

    if (moduleName === CHANGE_MODULE.BANNER || moduleName === CHANGE_MODULE.VIDEO_AD) {
        return (
            toShortText(afterData.title, 88)
            || toShortText(beforeData.title, 88)
            || toShortText(payloadData.title, 88)
        );
    }

    return '';
};

// Tạo nhãn mục tiêu chuẩn hóa cho từng module để hiển thị danh sách duyệt nhất quán.
export const buildTargetLabel = ({
    module,
    operation,
    category,
    targetId,
    testTargetId,
    payload,
    preview,
}) => {
    const moduleName = sanitizeId(module);
    const normalizedCategory = sanitizeId(
        category || payload?.category || preview?.after?.category || preview?.before?.category
    );
    const snippet = extractTargetSnippet(moduleName, preview, payload);
    const resolvedTargetId = sanitizeId(testTargetId || targetId);

    if (moduleName === CHANGE_MODULE.QUESTION || moduleName === CHANGE_MODULE.EXAM) {
        if (moduleName === CHANGE_MODULE.QUESTION) {
            const bulkPayload = parseQuestionBulkUpdateTopicPayload(payload);
            if (bulkPayload) {
                return snippet || `Cập nhật chuyên đề hàng loạt (${bulkPayload.totalTargets || bulkPayload.updates.length} câu hỏi)`;
            }

            const bulkStatusPayload = parseQuestionBulkUpdateStatusPayload(payload);
            if (bulkStatusPayload) {
                const statusLabel = sanitizeId(bulkStatusPayload.status) || 'trạng thái đã chọn';
                return snippet || `Cập nhật trạng thái ${statusLabel} (${bulkStatusPayload.totalTargets || bulkStatusPayload.updates.length} câu hỏi)`;
            }

            const bulkDeletePayload = parseQuestionBulkDeletePayload(payload);
            if (bulkDeletePayload) {
                return snippet || `Xóa nhanh chuyên đề (${bulkDeletePayload.totalTargets || bulkDeletePayload.deletes.length} câu hỏi)`;
            }

            const syncExamHistoryPayload = parseQuestionSyncExamHistoryPayload(payload);
            if (syncExamHistoryPayload) {
                return snippet || 'Đồng bộ dữ liệu câu hỏi trong lịch sử thi';
            }

            // Tương thích ngược: request cũ có targetId dạng marker, không có action trong payload.
            if (resolvedTargetId === 'BULK_TOPIC_UPDATE') {
                return snippet || 'Cập nhật chuyên đề hàng loạt';
            }
            if (resolvedTargetId === 'BULK_STATUS_UPDATE') {
                return snippet || 'Cập nhật trạng thái hàng loạt';
            }
            if (resolvedTargetId === 'BULK_QUESTION_DELETE') {
                return snippet || 'Xóa nhanh theo chuyên đề';
            }
        }
        if (moduleName === CHANGE_MODULE.EXAM) {
            const bulkStatusPayload = parseExamBulkUpdateStatusPayload(payload);
            if (bulkStatusPayload) {
                const statusLabel = sanitizeId(bulkStatusPayload.status) || 'trạng thái đã chọn';
                return snippet || `Cập nhật trạng thái ${statusLabel} (${bulkStatusPayload.totalTargets || bulkStatusPayload.updates.length} bộ đề)`;
            }
            if (resolvedTargetId === 'BULK_EXAM_STATUS_UPDATE') {
                return snippet || 'Cập nhật trạng thái bộ đề hàng loạt';
            }
        }

        const categoryLabel = normalizedCategory || '--';
        if (snippet) return `${categoryLabel} | ${snippet}`;
        return `${categoryLabel} | ${operation === CHANGE_OPERATION.CREATE ? 'CREATE' : (resolvedTargetId || '--')}`;
    }

    if (moduleName === CHANGE_MODULE.ESSAY || moduleName === CHANGE_MODULE.ANNOUNCEMENT) {
        if (snippet) return snippet;
        return operation === CHANGE_OPERATION.CREATE ? 'CREATE' : (resolvedTargetId || '--');
    }

    if (moduleName === CHANGE_MODULE.DICTIONARY) {
        if (snippet) return `Thuật ngữ: ${snippet}`;
        return operation === CHANGE_OPERATION.CREATE ? 'CREATE' : (resolvedTargetId || '--');
    }

    if (moduleName === CHANGE_MODULE.TOPIC) {
        const categoryLabel = normalizedCategory || '--';
        if (snippet) return `${categoryLabel} | ${snippet}`;
        return `${categoryLabel} | ${operation === CHANGE_OPERATION.CREATE ? 'CREATE' : (resolvedTargetId || '--')}`;
    }

    if (moduleName === CHANGE_MODULE.LESSON) {
        const categoryLabel = normalizedCategory || '--';
        const topicLabel = sanitizeId(
            preview?.after?.topicId || preview?.before?.topicId || payload?.topicId
        );
        if (snippet) return `${categoryLabel} | ${snippet}`;
        return `${categoryLabel} | ${topicLabel || (operation === CHANGE_OPERATION.CREATE ? 'CREATE' : (resolvedTargetId || '--'))}`;
    }

    if (moduleName === CHANGE_MODULE.BANNER) {
        if (snippet) return `Banner: ${snippet}`;
        return operation === CHANGE_OPERATION.CREATE ? 'CREATE' : (resolvedTargetId || '--');
    }

    if (moduleName === CHANGE_MODULE.VIDEO_AD) {
        if (snippet) return `Video ads: ${snippet}`;
        return operation === CHANGE_OPERATION.CREATE ? 'CREATE' : (resolvedTargetId || '--');
    }

    return resolvedTargetId || '--';
};

export const buildRequestSummary = ({ module, operation, targetLabel }) => {
    const operationLabel = OPERATION_LABELS[operation] || 'Thao tác';
    const moduleLabel = MODULE_LABELS[module] || 'dữ liệu';
    const targetText = toShortText(targetLabel, 140);
    return targetText
        ? `${operationLabel} ${moduleLabel}: ${targetText}`
        : `${operationLabel} ${moduleLabel}`;
};

export default {
    mapDictionaryDoc,
    mapDictionaryAutoAnnotateSnapshotItem,
    mapQuestionDoc,
    mapEssayDoc,
    mapTopicDoc,
    mapLessonDoc,
    mapAnnouncementDoc,
    mapBannerDoc,
    mapVideoAdDoc,
    mapExamDoc,
    normalizePreview,
    buildTargetLabel,
    buildRequestSummary,
};
