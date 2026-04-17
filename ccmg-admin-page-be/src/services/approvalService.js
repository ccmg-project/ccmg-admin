import mongoose from 'mongoose';
import { randomUUID } from 'crypto';
import { isModuleApprovalEnabled } from './approvalConfig.js';
import { stageChangeOnTestBeforeApproval } from './approvalStagingService.js';
import {
    getMappedProductionTargetId,
    upsertChangeTargetMap,
    removeChangeTargetMap,
} from './changeTargetMapService.js';
import { cleanupDictionaryReferencesByModels } from './dictionaryAnnotationCleanupService.js';
import {
    getProductionDictionaryModel,
    getProductionEssayModel,
    getProductionQuestionModel,
    getProductionTopicModel,
    getProductionLessonModel,
    getProductionAnnouncementModel,
    getProductionExamModel,
    getProductionBannerModel,
    getProductionVideoAdModel,
} from './productionModelService.js';
import { getApprovalDataConnection } from '../config/approvalDatabase.js';
import {
    capitalizeFirstCharacter,
    normalizeHtmlContent,
    normalizeMultilineContent,
    normalizeOptionText,
    normalizeQuestionContent,
} from '../utils/textSanitizer.js';
import { buildStoredEssayPayloadWithMarkup, buildStoredQuestionPayloadWithMarkup } from '../utils/questionAnnotationStorage.js';
import { decodeTextWithAnnotationMarkup } from '../utils/annotationMarkup.js';
import {
    buildMultipleChoiceContentKey,
    buildMultipleChoiceOptionState,
    pickBestCompatibleOptionCandidate,
} from '../utils/multipleChoiceDuplicate.js';
import {
    syncDictionaryAutoAnnotationForQuestions,
    syncBulkDictionaryAutoAnnotationForQuestions,
} from './dictionaryAutoAnnotationService.js';
import { normalizeAnnouncementPriorities } from './announcementPriorityService.js';
import Question from '../models/Question.js';
import Essay from '../models/Essay.js';
import Dictionary from '../models/Dictionary.js';
import Topic from '../models/Topic.js';
import Lesson from '../models/Lesson.js';
import Announcement from '../models/Announcement.js';
import Exam from '../models/Exam.js';
import Banner from '../models/Banner.js';
import VideoAd from '../models/VideoAd.js';
import {
    getChangeRequestModel,
    CHANGE_MODULE,
    CHANGE_OPERATION,
    CHANGE_BATCH_TYPE,
    CHANGE_STATUS,
} from '../models/ChangeRequest.js';

let StagingQuestionModel = null;
let StagingEssayModel = null;
let StagingDictionaryModel = null;
let StagingTopicModel = null;
let StagingLessonModel = null;
let StagingAnnouncementModel = null;
let StagingExamModel = null;
let StagingBannerModel = null;
let StagingVideoAdModel = null;

const sanitizeId = (value) => {
    if (typeof value === 'string' || typeof value === 'number') {
        return value.toString().trim();
    }

    // Chuẩn hóa `_id` kiểu ObjectId từ MongoDB để tránh mất ID khi dùng `.lean()`.
    if (value && typeof value === 'object' && typeof value.toHexString === 'function') {
        return value.toHexString().trim();
    }

    return '';
};

const sanitizeText = (value) => (typeof value === 'string' ? value.trim() : '');

const getStagingQuestionModel = () => {
    if (StagingQuestionModel) return StagingQuestionModel;
    const connection = getApprovalDataConnection();
    StagingQuestionModel = connection.model('ApprovalStagingQuestion', Question.schema, 'questions');
    return StagingQuestionModel;
};

const getStagingEssayModel = () => {
    if (StagingEssayModel) return StagingEssayModel;
    const connection = getApprovalDataConnection();
    StagingEssayModel = connection.model('ApprovalStagingEssay', Essay.schema, 'essays');
    return StagingEssayModel;
};

const getStagingDictionaryModel = () => {
    if (StagingDictionaryModel) return StagingDictionaryModel;
    const connection = getApprovalDataConnection();
    StagingDictionaryModel = connection.model('ApprovalStagingDictionary', Dictionary.schema, 'dictionaries');
    return StagingDictionaryModel;
};

const getStagingTopicModel = () => {
    if (StagingTopicModel) return StagingTopicModel;
    const connection = getApprovalDataConnection();
    StagingTopicModel = connection.model('ApprovalStagingTopic', Topic.schema, 'topics');
    return StagingTopicModel;
};

const getStagingLessonModel = () => {
    if (StagingLessonModel) return StagingLessonModel;
    const connection = getApprovalDataConnection();
    StagingLessonModel = connection.model('ApprovalStagingLesson', Lesson.schema, 'lessons');
    return StagingLessonModel;
};

const getStagingAnnouncementModel = () => {
    if (StagingAnnouncementModel) return StagingAnnouncementModel;
    const connection = getApprovalDataConnection();
    StagingAnnouncementModel = connection.model(
        'ApprovalStagingAnnouncement',
        Announcement.schema,
        'announcements'
    );
    return StagingAnnouncementModel;
};

const getStagingExamModel = () => {
    if (StagingExamModel) return StagingExamModel;
    const connection = getApprovalDataConnection();
    StagingExamModel = connection.model('ApprovalStagingExam', Exam.schema, 'exams');
    return StagingExamModel;
};

const getStagingBannerModel = () => {
    if (StagingBannerModel) return StagingBannerModel;
    const connection = getApprovalDataConnection();
    StagingBannerModel = connection.model('ApprovalStagingBanner', Banner.schema, 'banners');
    return StagingBannerModel;
};

const getStagingVideoAdModel = () => {
    if (StagingVideoAdModel) return StagingVideoAdModel;
    const connection = getApprovalDataConnection();
    StagingVideoAdModel = connection.model('ApprovalStagingVideoAd', VideoAd.schema, 'video_ads');
    return StagingVideoAdModel;
};

const sanitizeRequester = (requester = {}) => {
    const id = sanitizeId(requester.id);
    const username = sanitizeId(requester.username);
    if (!id || !username) {
        const error = new Error('Người tạo yêu cầu không hợp lệ.');
        error.status = 400;
        throw error;
    }

    return {
        id,
        username,
        displayName: sanitizeId(requester.displayName) || username,
        roles: Array.isArray(requester.roles)
            ? requester.roles.map((role) => sanitizeId(role)).filter(Boolean)
            : [],
    };
};

const sanitizePayloadObject = (value) => (
    value && typeof value === 'object' && !Array.isArray(value) ? { ...value } : {}
);

const normalizeDictionaryTerm = (value) => normalizeQuestionContent(value);
const normalizeDictionaryDefinition = (value) => normalizeMultilineContent(value);
const DICTIONARY_BULK_AUTO_ANNOTATE_ACTION = 'bulk_auto_annotate';
const normalizeDictionaryIdList = (dictionaryIds = []) => (
    Array.from(new Set(
        (Array.isArray(dictionaryIds) ? dictionaryIds : [])
            .map((item) => sanitizeId(item))
            .filter(Boolean)
    ))
);
const parseDictionaryBulkAutoAnnotatePayload = (payload = {}) => {
    const action = sanitizeId(payload?.action);
    if (action !== DICTIONARY_BULK_AUTO_ANNOTATE_ACTION) return null;

    return {
        action,
        enabled: Boolean(payload?.enabled),
        dictionaryIds: normalizeDictionaryIdList(payload?.dictionaryIds),
        totalTargets: Number.parseInt(payload?.totalTargets, 10) || 0,
    };
};
const isDictionaryBulkAutoAnnotatePayload = (payload = {}) => Boolean(
    parseDictionaryBulkAutoAnnotatePayload(payload)
);
const mapDictionaryBulkSnapshotItem = (item = {}) => ({
    id: sanitizeId(item?.id || item?._id),
    term: normalizeDictionaryTerm(item?.term),
    autoAnnotateEnabled: Boolean(item?.autoAnnotateEnabled),
    updatedAt: normalizeAnnouncementDate(item?.updatedAt, null),
});
const parseDictionaryBulkSnapshotItems = (items = []) => (
    (Array.isArray(items) ? items : [])
        .map((item) => mapDictionaryBulkSnapshotItem(item))
        .filter((item) => item.id)
);
const normalizeTopicName = (value) => normalizeQuestionContent(value);
const normalizeLessonName = (value) => normalizeQuestionContent(value);
const normalizeBannerTitle = (value) => normalizeQuestionContent(value);
const normalizeVideoAdTitle = (value) => normalizeQuestionContent(value);
const EXAM_TYPES = new Set(['multiple-choice', 'essay']);
const normalizeExamName = (value) => sanitizeText(value).replace(/\s+/g, ' ').trim();
const normalizeExamType = (value, fallback = 'multiple-choice') => {
    const normalizedType = sanitizeId(value).toLowerCase();
    if (!normalizedType) return fallback;
    if (EXAM_TYPES.has(normalizedType)) return normalizedType;

    const error = new Error('Loại bộ đề không hợp lệ.');
    error.status = 400;
    throw error;
};
const normalizeExamTime = (value, fallback = 7200) => {
    if (value === undefined || value === null || value === '') return fallback;
    const parsedTime = Number.parseInt(value, 10);
    if (!Number.isInteger(parsedTime) || parsedTime < 1) {
        const error = new Error('Thời gian bộ đề phải là số nguyên dương.');
        error.status = 400;
        throw error;
    }
    return parsedTime;
};
const normalizeExamQuestions = (questions = []) => {
    if (!Array.isArray(questions) || questions.length === 0) {
        const error = new Error('Danh sách câu hỏi của bộ đề không hợp lệ.');
        error.status = 400;
        throw error;
    }

    const usedQuestionIds = new Set();
    return questions.map((item, index) => {
        const questionId = sanitizeId(item?.questionId);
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
const normalizeAnnouncementDate = (value, fallback = null) => {
    if (value === null || value === undefined || value === '') return fallback;
    const parsedDate = value instanceof Date ? value : new Date(value);
    return Number.isNaN(parsedDate.getTime()) ? fallback : parsedDate;
};
const normalizeBoolean = (value, fallback = false) => {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') {
        const normalized = value.trim().toLowerCase();
        if (['true', '1', 'yes', 'on'].includes(normalized)) return true;
        if (['false', '0', 'no', 'off'].includes(normalized)) return false;
    }
    if (typeof value === 'number') return value !== 0;
    return fallback;
};
const ensureDateRangeValid = (startDate, endDate, contextLabel = 'dữ liệu') => {
    if (startDate && endDate && endDate.getTime() <= startDate.getTime()) {
        const error = new Error(`Ngày kết thúc phải sau ngày bắt đầu (${contextLabel}).`);
        error.status = 400;
        throw error;
    }
};
const normalizeAnnouncementPriorityUpdates = (updates = []) => {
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
const isDifferentDate = (oldValue, newValue) => {
    const oldDate = normalizeAnnouncementDate(oldValue, null);
    const newDate = normalizeAnnouncementDate(newValue, null);
    if (!oldDate && !newDate) return false;
    if (!oldDate || !newDate) return true;
    return oldDate.getTime() !== newDate.getTime();
};
const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const createFlexibleRegex = (value) => {
    const escaped = escapeRegex(value.trim());
    const flexibleSpaces = escaped.replace(/\s+/g, '\\s+');
    return new RegExp(`^${flexibleSpaces}$`, 'i');
};

const toObjectIdIfValid = (value) => {
    const normalizedValue = sanitizeId(value);
    if (!normalizedValue || !mongoose.Types.ObjectId.isValid(normalizedValue)) return null;
    return new mongoose.Types.ObjectId(normalizedValue);
};

const getRequestTestTargetId = (requestDoc) =>
    sanitizeId(requestDoc?.staging?.testTargetId || requestDoc?.targetId);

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

const normalizePreview = (preview) => {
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
        return (
            toShortText(afterData.content, 88)
            || toShortText(beforeData.content, 88)
            || toShortText(payloadData.content, 88)
        );
    }

    if (moduleName === CHANGE_MODULE.EXAM) {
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
        const reorderUpdates = normalizeAnnouncementPriorityUpdates(payloadData.priorityUpdates);
        if (reorderUpdates.length > 0) {
            return `Sắp xếp ưu tiên ${reorderUpdates.length} thông báo`;
        }
        return (
            toShortText(afterData.title, 88)
            || toShortText(beforeData.title, 88)
            || toShortText(payloadData.title, 88)
        );
    }

    if (moduleName === CHANGE_MODULE.BANNER) {
        return (
            toShortText(afterData.title, 88)
            || toShortText(beforeData.title, 88)
            || toShortText(payloadData.title, 88)
        );
    }

    if (moduleName === CHANGE_MODULE.VIDEO_AD) {
        return (
            toShortText(afterData.title, 88)
            || toShortText(beforeData.title, 88)
            || toShortText(payloadData.title, 88)
        );
    }

    return '';
};

const buildTargetLabel = ({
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

    if (moduleName === CHANGE_MODULE.QUESTION) {
        const categoryLabel = normalizedCategory || '--';
        if (snippet) return `${categoryLabel} | ${snippet}`;
        return `${categoryLabel} | ${operation === CHANGE_OPERATION.CREATE ? 'CREATE' : (resolvedTargetId || '--')}`;
    }

    if (moduleName === CHANGE_MODULE.ESSAY) {
        if (snippet) return snippet;
        return operation === CHANGE_OPERATION.CREATE ? 'CREATE' : (resolvedTargetId || '--');
    }

    if (moduleName === CHANGE_MODULE.EXAM) {
        const categoryLabel = normalizedCategory || '--';
        if (snippet) return `${categoryLabel} | ${snippet}`;
        return `${categoryLabel} | ${operation === CHANGE_OPERATION.CREATE ? 'CREATE' : (resolvedTargetId || '--')}`;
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

    if (moduleName === CHANGE_MODULE.ANNOUNCEMENT) {
        if (snippet) return snippet;
        return operation === CHANGE_OPERATION.CREATE ? 'CREATE' : (resolvedTargetId || '--');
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

const buildRequestSummary = ({ module, operation, targetLabel }) => {
    const operationLabel = OPERATION_LABELS[operation] || 'Thao tác';
    const moduleLabel = MODULE_LABELS[module] || 'dữ liệu';
    const targetText = toShortText(targetLabel, 140);
    return targetText
        ? `${operationLabel} ${moduleLabel}: ${targetText}`
        : `${operationLabel} ${moduleLabel}`;
};

const mapChangeRequest = (doc) => {
    if (!doc) return null;
    return {
        id: doc.id,
        requestId: doc.requestId,
        module: doc.module,
        operation: doc.operation,
        status: doc.status,
        category: doc.category || '',
        targetId: doc.targetId || '',
        batchId: doc.batchId || '',
        batchType: doc.batchType || '',
        batchOrder: Number.isInteger(doc.batchOrder) ? doc.batchOrder : 0,
        batchStt: sanitizeId(doc.batchStt),
        targetLabel: doc.targetLabel || '',
        summary: doc.summary || '',
        payload: doc.payload || null,
        preview: normalizePreview(doc.preview || {}),
        requestedBy: doc.requestedBy || null,
        staging: doc.staging || {},
        review: doc.review || {},
        apply: doc.apply || {},
        rollback: doc.rollback || {},
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
    };
};

const mapChangeRequestSummary = (doc) => {
    if (!doc) return null;
    return {
        id: doc.id,
        requestId: doc.requestId,
        module: doc.module,
        operation: doc.operation,
        status: doc.status,
        category: doc.category || '',
        targetId: doc.targetId || '',
        batchId: doc.batchId || '',
        batchType: doc.batchType || '',
        batchOrder: Number.isInteger(doc.batchOrder) ? doc.batchOrder : 0,
        batchStt: sanitizeId(doc.batchStt),
        targetLabel: doc.targetLabel || '',
        summary: doc.summary || '',
        requestedBy: doc.requestedBy || null,
        staging: doc.staging || {},
        review: doc.review || {},
        apply: doc.apply || {},
        rollback: doc.rollback || {},
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
    };
};

const enrichChangeRequestSummary = async (doc) => {
    const mappedDoc = mapChangeRequestSummary(doc);
    if (!mappedDoc) return null;

    const dependencyState = [CHANGE_STATUS.PENDING, CHANGE_STATUS.FAILED].includes(mappedDoc.status)
        ? await getRequestDependencyState(doc)
        : { isBlocked: false, blockingRequestId: '', reason: '' };

    return {
        ...mappedDoc,
        dependency: dependencyState,
    };
};

const enrichChangeRequestDetail = async (doc) => {
    const mappedDoc = mapChangeRequest(doc);
    if (!mappedDoc) return null;
    const dependencyState = await getRequestDependencyState(doc);
    return {
        ...mappedDoc,
        dependency: dependencyState,
    };
};

const parseListQuery = (query = {}) => {
    const page = Number.parseInt(query.page, 10);
    const limit = Number.parseInt(query.limit, 10);

    const normalizedPage = Number.isInteger(page) && page > 0 ? page : 1;
    const normalizedLimit = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 100) : 20;

    return {
        page: normalizedPage,
        limit: normalizedLimit,
        status: sanitizeId(query.status),
        module: sanitizeId(query.module),
        operation: sanitizeId(query.operation),
        search: sanitizeId(query.search),
    };
};

const buildListFilter = ({ status, module, operation, search }) => {
    const filter = {};

    if (status && Object.values(CHANGE_STATUS).includes(status)) {
        filter.status = status;
    }
    if (module && Object.values(CHANGE_MODULE).includes(module)) {
        filter.module = module;
    }
    if (operation && Object.values(CHANGE_OPERATION).includes(operation)) {
        filter.operation = operation;
    }

    if (search) {
        const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        filter.$or = [
            { requestId: { $regex: regex } },
            { targetId: { $regex: regex } },
            { targetLabel: { $regex: regex } },
            { summary: { $regex: regex } },
            { category: { $regex: regex } },
            { 'requestedBy.username': { $regex: regex } },
            { 'requestedBy.displayName': { $regex: regex } },
        ];
    }

    return filter;
};

const getQuestionCategory = (changeRequest) => {
    const category = sanitizeId(changeRequest.category || changeRequest.payload?.category);
    if (!category) {
        const error = new Error('Yêu cầu cho question thiếu category.');
        error.status = 400;
        throw error;
    }
    return category;
};

const getModuleLabel = (moduleName) => {
    if (moduleName === CHANGE_MODULE.QUESTION) return 'question';
    if (moduleName === CHANGE_MODULE.ESSAY) return 'essay';
    if (moduleName === CHANGE_MODULE.EXAM) return 'exam';
    if (moduleName === CHANGE_MODULE.DICTIONARY) return 'dictionary';
    if (moduleName === CHANGE_MODULE.TOPIC) return 'topic';
    if (moduleName === CHANGE_MODULE.LESSON) return 'lesson';
    if (moduleName === CHANGE_MODULE.ANNOUNCEMENT) return 'announcement';
    if (moduleName === CHANGE_MODULE.BANNER) return 'banner';
    if (moduleName === CHANGE_MODULE.VIDEO_AD) return 'video_ad';
    return 'dữ liệu';
};

const getProductionModelByModule = (moduleName) => {
    if (moduleName === CHANGE_MODULE.QUESTION) return getProductionQuestionModel();
    if (moduleName === CHANGE_MODULE.ESSAY) return getProductionEssayModel();
    if (moduleName === CHANGE_MODULE.EXAM) return getProductionExamModel();
    if (moduleName === CHANGE_MODULE.DICTIONARY) return getProductionDictionaryModel();
    if (moduleName === CHANGE_MODULE.TOPIC) return getProductionTopicModel();
    if (moduleName === CHANGE_MODULE.LESSON) return getProductionLessonModel();
    if (moduleName === CHANGE_MODULE.ANNOUNCEMENT) return getProductionAnnouncementModel();
    if (moduleName === CHANGE_MODULE.BANNER) return getProductionBannerModel();
    if (moduleName === CHANGE_MODULE.VIDEO_AD) return getProductionVideoAdModel();
    return null;
};

const existsById = async (model, id) => {
    const objectId = toObjectIdIfValid(id);
    if (!model || !objectId) return false;
    const exists = await model.exists({ _id: objectId });
    return Boolean(exists);
};

const findProductionTargetIdByTitleFallback = async (requestDoc, productionModel) => {
    const module = sanitizeId(requestDoc?.module);
    if (![CHANGE_MODULE.BANNER, CHANGE_MODULE.VIDEO_AD].includes(module)) {
        return '';
    }

    const payload = sanitizePayloadObject(requestDoc?.payload);
    const previewAfterTitle = sanitizeId(requestDoc?.preview?.after?.title);
    const previewBeforeTitle = sanitizeId(requestDoc?.preview?.before?.title);
    const payloadTitle = sanitizeId(payload?.title);
    const sourceTitle = payloadTitle || previewAfterTitle || previewBeforeTitle;
    const normalizedTitle = module === CHANGE_MODULE.BANNER
        ? normalizeBannerTitle(sourceTitle)
        : normalizeVideoAdTitle(sourceTitle);
    if (!normalizedTitle) return '';

    const matchedDoc = await productionModel.findOne(
        { title: { $regex: createFlexibleRegex(normalizedTitle) } },
        '_id'
    ).sort({ updatedAt: -1 });
    const productionTargetId = sanitizeId(matchedDoc?._id);
    if (!productionTargetId) return '';

    const testTargetId = getRequestTestTargetId(requestDoc);
    if (testTargetId) {
        await upsertChangeTargetMap({
            module,
            productionTargetId,
            testTargetId,
            sourceRequestId: sanitizeId(requestDoc?.requestId),
        });
    }

    return productionTargetId;
};

const getRequestDependencyState = async (requestDoc) => {
    if (!requestDoc || requestDoc.operation === CHANGE_OPERATION.CREATE) {
        return { isBlocked: false, blockingRequestId: '', reason: '' };
    }

    const testTargetId = getRequestTestTargetId(requestDoc);
    if (!testTargetId) {
        return { isBlocked: false, blockingRequestId: '', reason: '' };
    }

    const ChangeRequest = getChangeRequestModel();
    const sameTargetFilter = {
        module: requestDoc.module,
        requestId: { $ne: requestDoc.requestId },
        createdAt: { $lt: requestDoc.createdAt },
        $or: [
            { 'staging.testTargetId': testTargetId },
            { targetId: testTargetId },
        ],
    };

    const blockingRequest = await ChangeRequest.findOne({
        ...sameTargetFilter,
        status: { $in: [CHANGE_STATUS.PENDING, CHANGE_STATUS.APPROVED, CHANGE_STATUS.FAILED] },
    }).sort({ createdAt: 1 });

    if (blockingRequest) {
        return {
            isBlocked: true,
            blockingRequestId: sanitizeId(blockingRequest.requestId),
            reason: `Bị chặn bởi request trước đó (${blockingRequest.requestId}) chưa hoàn tất.`,
        };
    }

    // Chặn duyệt UPDATE/DELETE sau khi dữ liệu đã bị xóa ở request trước.
    const appliedDeleteRequest = await ChangeRequest.findOne({
        ...sameTargetFilter,
        operation: CHANGE_OPERATION.DELETE,
        status: CHANGE_STATUS.APPLIED,
    }).sort({ createdAt: -1 });

    if (appliedDeleteRequest) {
        return {
            isBlocked: true,
            blockingRequestId: sanitizeId(appliedDeleteRequest.requestId),
            reason: `Dữ liệu đã bị xóa bởi request trước đó (${appliedDeleteRequest.requestId}).`,
        };
    }

    const rejectedButRollbackFailedRequest = await ChangeRequest.findOne({
        ...sameTargetFilter,
        status: CHANGE_STATUS.REJECTED,
        'rollback.status': 'FAILED',
    }).sort({ createdAt: -1 });

    if (rejectedButRollbackFailedRequest) {
        return {
            isBlocked: true,
            blockingRequestId: sanitizeId(rejectedButRollbackFailedRequest.requestId),
            reason: `Request trước đó (${rejectedButRollbackFailedRequest.requestId}) đã bị từ chối nhưng rollback test thất bại.`,
        };
    }

    return { isBlocked: false, blockingRequestId: '', reason: '' };
};

const ensureNoBlockingPreviousRequests = async (requestDoc) => {
    const dependencyState = await getRequestDependencyState(requestDoc);
    if (!dependencyState.isBlocked) return;

    const error = new Error(dependencyState.reason || 'Request đang bị chặn bởi quan hệ phụ thuộc.');
    error.status = 409;
    error.details = dependencyState;
    throw error;
};

const resolveProductionTargetIdForApply = async (requestDoc) => {
    const module = requestDoc.module;
    const moduleLabel = getModuleLabel(module);
    const productionModel = getProductionModelByModule(module);
    if (!productionModel) {
        const error = new Error('Module thay đổi không được hỗ trợ.');
        error.status = 400;
        throw error;
    }

    const targetId = sanitizeId(requestDoc.targetId);
    const testTargetId = getRequestTestTargetId(requestDoc);
    const lookupTestTargetId = testTargetId || targetId;

    if (targetId && await existsById(productionModel, targetId)) {
        return targetId;
    }

    if (lookupTestTargetId) {
        const mappedProductionId = await getMappedProductionTargetId(module, lookupTestTargetId);
        if (mappedProductionId && await existsById(productionModel, mappedProductionId)) {
            return mappedProductionId;
        }
    }

    // Với luồng mới, _id test và production có thể trùng nhau khi CREATE được duyệt.
    if (lookupTestTargetId && await existsById(productionModel, lookupTestTargetId)) {
        return lookupTestTargetId;
    }

    // Banner/video ads có thể lệch _id giữa test và production nên bổ sung tra cứu theo tiêu đề.
    const fallbackTargetIdByTitle = await findProductionTargetIdByTitleFallback(
        requestDoc,
        productionModel
    );
    if (fallbackTargetIdByTitle) {
        return fallbackTargetIdByTitle;
    }

    // Nếu chưa tìm được bản ghi production, kiểm tra trạng thái CREATE phụ thuộc.
    if (lookupTestTargetId) {
        const ChangeRequest = getChangeRequestModel();
        const latestCreateRequest = await ChangeRequest.findOne({
            module,
            operation: CHANGE_OPERATION.CREATE,
            $or: [
                { 'staging.testTargetId': lookupTestTargetId },
                { targetId: lookupTestTargetId },
            ],
        }).sort({ createdAt: -1 });

        if (latestCreateRequest) {
            if ([CHANGE_STATUS.PENDING, CHANGE_STATUS.APPROVED, CHANGE_STATUS.FAILED].includes(latestCreateRequest.status)) {
                const error = new Error(
                    `Bản ghi ${moduleLabel} trên production chưa sẵn sàng. Hãy xử lý xong request CREATE (${latestCreateRequest.requestId}) trước.`
                );
                error.status = 409;
                throw error;
            }

            if (latestCreateRequest.status === CHANGE_STATUS.REJECTED) {
                const error = new Error(
                    `Không thể áp dụng ${moduleLabel} vì request CREATE trước đó đã bị từ chối.`
                );
                error.status = 409;
                throw error;
            }

            if (latestCreateRequest.status === CHANGE_STATUS.APPLIED) {
                const appliedId = sanitizeId(
                    latestCreateRequest.apply?.applyResult?.id || latestCreateRequest.apply?.applyResult?._id
                );
                if (appliedId && await existsById(productionModel, appliedId)) {
                    return appliedId;
                }
            }
        }
    }

    const error = new Error(`Không tìm thấy ${moduleLabel} trên production để áp dụng thay đổi.`);
    error.status = 404;
    throw error;
};


const normalizeComparableContent = (value) => normalizeQuestionContent(value).toLowerCase();
const DUPLICATE_ACTION = Object.freeze({
    CREATE: 'create',
    UPDATE: 'update',
    EXACT: 'exact',
});

// Chuẩn hóa đáp án để so trùng theo nội dung đáp án, không phụ thuộc vị trí A/B/C...
const sanitizeMultipleChoiceOptionsForCompare = (options = []) => (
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

// Đồng bộ chuẩn hóa nội dung giữa luồng duyệt và luồng lưu trực tiếp.
const normalizeQuestionPayloadForSave = (payload = {}) => {
    const safePayload = payload && typeof payload === 'object' ? payload : {};
    return {
        ...safePayload,
        content: capitalizeFirstCharacter(normalizeQuestionContent(safePayload.content)),
    };
};

const normalizeEssayPayloadForSave = (payload = {}) => {
    const safePayload = payload && typeof payload === 'object' ? payload : {};
    return {
        ...safePayload,
        content: capitalizeFirstCharacter(normalizeQuestionContent(safePayload.content)),
    };
};

const checkDuplicateQuestionOnProduction = async (model, category, content, options, excludeId = '') => {
    // Phân loại theo 3 trạng thái:
    // - create: chưa có bản ghi tương thích
    // - update/exact: đã có bản ghi cần gộp cập nhật hoặc trùng hoàn toàn
    const normalizedCategory = sanitizeId(category);
    const normalizedContent = normalizeQuestionContent(content);
    const normalizedExcludeId = sanitizeId(excludeId);
    const contentKey = buildMultipleChoiceContentKey(normalizedContent);
    if (!normalizedCategory || !contentKey) {
        return {
            action: DUPLICATE_ACTION.CREATE,
            targetId: '',
            matchedCandidate: null,
        };
    }

    const query = { category: normalizedCategory };
    if (normalizedExcludeId) {
        query._id = { $ne: normalizedExcludeId };
    }

    const candidates = await model.find(query, '_id content options updatedAt').sort({ updatedAt: -1 }).lean();
    const sameContentCandidates = candidates
        .map((item) => {
            const id = sanitizeId(item?._id || item?.id);
            const decodedContent = decodeTextWithAnnotationMarkup(item?.content || '').text;
            if (!id || buildMultipleChoiceContentKey(decodedContent) !== contentKey) return null;
            return {
                id,
                optionState: buildMultipleChoiceOptionState(
                    sanitizeMultipleChoiceOptionsForCompare(item?.options || [])
                ),
                updatedAt: item?.updatedAt || null,
            };
        })
        .filter(Boolean);

    if (!sameContentCandidates.length) {
        return {
            action: DUPLICATE_ACTION.CREATE,
            targetId: '',
            matchedCandidate: null,
        };
    }

    const incomingOptionState = buildMultipleChoiceOptionState(
        sanitizeMultipleChoiceOptionsForCompare(options)
    );
    const picked = pickBestCompatibleOptionCandidate(incomingOptionState, sameContentCandidates);
    if (!picked) {
        return {
            action: DUPLICATE_ACTION.CREATE,
            targetId: '',
            matchedCandidate: null,
        };
    }

    const isExact = picked.comparison.isEqualOptionSet && picked.comparison.isEqualCorrectSet;
    return {
        action: isExact ? DUPLICATE_ACTION.EXACT : DUPLICATE_ACTION.UPDATE,
        targetId: sanitizeId(picked.candidate?.id),
        matchedCandidate: picked.candidate || null,
    };
};

const applyQuestionChange = async (changeRequest) => {
    const ProductionQuestionModel = getProductionQuestionModel();
    const category = getQuestionCategory(changeRequest);
    const payload = normalizeQuestionPayloadForSave(sanitizePayloadObject(changeRequest.payload));
    const storedPayload = buildStoredQuestionPayloadWithMarkup({
        content: payload.content,
        explanation: payload.explanation,
        options: payload.options,
        annotations: payload.annotations,
    });
    const requesterInfo = changeRequest.requestedBy || null;
    const testTargetId = getRequestTestTargetId(changeRequest);

    if (changeRequest.operation === CHANGE_OPERATION.CREATE) {
        const duplicateDecision = await checkDuplicateQuestionOnProduction(
            ProductionQuestionModel,
            category,
            payload.content,
            payload.options
        );

        if (duplicateDecision.action !== DUPLICATE_ACTION.CREATE) {
            const updateData = {
                ...payload,
                ...storedPayload,
                category,
                ...(requesterInfo ? { lastEditedBy: requesterInfo } : {}),
            };
            delete updateData.id;
            delete updateData._id;

            const updatedDoc = await ProductionQuestionModel.findByIdAndUpdate(
                toObjectIdIfValid(duplicateDecision.targetId),
                updateData,
                { new: true }
            );
            if (!updatedDoc) {
                const error = new Error('Không tìm thấy question trên production để cập nhật.');
                error.status = 404;
                throw error;
            }
            return { id: sanitizeId(updatedDoc._id) };
        }

        const createData = {
            ...payload,
            ...storedPayload,
            category,
            ...(requesterInfo ? { lastEditedBy: requesterInfo } : {}),
        };
        delete createData.id;

        const forcedId = toObjectIdIfValid(testTargetId);
        if (forcedId) {
            createData._id = forcedId;
            const existed = await ProductionQuestionModel.findById(forcedId);
            if (existed) {
                return { id: sanitizeId(existed._id) };
            }
        }

        const createdDoc = await ProductionQuestionModel.create(createData);
        return { id: sanitizeId(createdDoc._id) };
    }
    const productionTargetId = await resolveProductionTargetIdForApply(changeRequest);
    if (productionTargetId) {
        changeRequest.targetId = productionTargetId;
    }

    if (changeRequest.operation === CHANGE_OPERATION.UPDATE) {
        const duplicateDecision = await checkDuplicateQuestionOnProduction(
            ProductionQuestionModel,
            category,
            payload.content,
            payload.options,
            productionTargetId
        );
        if (duplicateDecision.action !== DUPLICATE_ACTION.CREATE) {
            const error = new Error('Câu hỏi trắc nghiệm đã tồn tại theo nội dung và đáp án.');
            error.status = 409;
            throw error;
        }

        const updateData = {
            ...payload,
            ...storedPayload,
            category,
            ...(requesterInfo ? { lastEditedBy: requesterInfo } : {}),
        };
        delete updateData.id;
        delete updateData._id;

        const updatedDoc = await ProductionQuestionModel.findByIdAndUpdate(
            toObjectIdIfValid(productionTargetId),
            updateData,
            { new: true }
        );

        if (!updatedDoc) {
            const error = new Error('Không tìm thấy question trên production để cập nhật.');
            error.status = 404;
            throw error;
        }

        return { id: sanitizeId(updatedDoc._id) };
    }

    if (changeRequest.operation === CHANGE_OPERATION.DELETE) {
        const deletedDoc = await ProductionQuestionModel.findByIdAndDelete(toObjectIdIfValid(productionTargetId));
        if (!deletedDoc) {
            const error = new Error('Không tìm thấy question trên production để xóa.');
            error.status = 404;
            throw error;
        }

        return { id: sanitizeId(deletedDoc._id) };
    }

    const error = new Error('Loại thao tác question không được hỗ trợ.');
    error.status = 400;
    throw error;
};

const applyEssayChange = async (changeRequest) => {
    const ProductionEssayModel = getProductionEssayModel();
    const payload = normalizeEssayPayloadForSave(sanitizePayloadObject(changeRequest.payload));
    const storedPayload = buildStoredEssayPayloadWithMarkup({
        content: payload.content,
        annotations: payload.annotations,
    });
    const requesterInfo = changeRequest.requestedBy || null;
    const testTargetId = getRequestTestTargetId(changeRequest);

    if (changeRequest.operation === CHANGE_OPERATION.CREATE) {
        const category = sanitizeId(payload.category);
        if (!category) {
            const error = new Error('Yêu cầu cho essay thiếu category.');
            error.status = 400;
            throw error;
        }

        const createData = {
            ...payload,
            ...storedPayload,
            category,
            ...(requesterInfo ? { lastEditedBy: requesterInfo } : {}),
        };
        delete createData.id;

        const forcedId = toObjectIdIfValid(testTargetId);
        if (forcedId) {
            createData._id = forcedId;
            const existed = await ProductionEssayModel.findById(forcedId);
            if (existed) {
                return { id: sanitizeId(existed._id) };
            }
        }

        const createdDoc = await ProductionEssayModel.create(createData);
        return { id: sanitizeId(createdDoc._id) };
    }
    const productionTargetId = await resolveProductionTargetIdForApply(changeRequest);
    changeRequest.targetId = productionTargetId;

    if (changeRequest.operation === CHANGE_OPERATION.UPDATE) {
        const updateData = {
            ...payload,
            ...storedPayload,
            ...(requesterInfo ? { lastEditedBy: requesterInfo } : {}),
        };
        delete updateData.id;
        delete updateData._id;

        const updatedDoc = await ProductionEssayModel.findByIdAndUpdate(
            toObjectIdIfValid(productionTargetId),
            updateData,
            { new: true }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy essay trên production để cập nhật.');
            error.status = 404;
            throw error;
        }

        return { id: sanitizeId(updatedDoc._id) };
    }

    if (changeRequest.operation === CHANGE_OPERATION.DELETE) {
        const deletedDoc = await ProductionEssayModel.findByIdAndDelete(toObjectIdIfValid(productionTargetId));
        if (!deletedDoc) {
            const error = new Error('Không tìm thấy essay trên production để xóa.');
            error.status = 404;
            throw error;
        }

        return { id: sanitizeId(deletedDoc._id) };
    }

    const error = new Error('Loại thao tác essay không được hỗ trợ.');
    error.status = 400;
    throw error;
};

const checkDuplicateDictionaryTerm = async (model, term, excludeId = '') => {
    const normalizedTerm = normalizeDictionaryTerm(term);
    if (!normalizedTerm) return false;

    const query = {
        term: { $regex: createFlexibleRegex(normalizedTerm) },
    };
    const normalizedExcludeId = sanitizeId(excludeId);
    if (normalizedExcludeId) {
        query._id = { $ne: normalizedExcludeId };
    }

    const exists = await model.exists(query);
    return Boolean(exists);
};

const applyDictionaryChange = async (changeRequest) => {
    const ProductionDictionaryModel = getProductionDictionaryModel();
    const ProductionQuestionModel = getProductionQuestionModel();
    const payload = sanitizePayloadObject(changeRequest.payload);
    const testTargetId = getRequestTestTargetId(changeRequest);
    if (changeRequest.operation === CHANGE_OPERATION.CREATE) {
        const term = normalizeDictionaryTerm(payload.term);
        const definition = normalizeDictionaryDefinition(payload.definition);
        const autoAnnotateEnabled = Boolean(payload.autoAnnotateEnabled);
        if (!term) {
            const error = new Error('Thuật ngữ không được để trống.');
            error.status = 400;
            throw error;
        }
        if (!definition) {
            const error = new Error('Định nghĩa không được để trống.');
            error.status = 400;
            throw error;
        }
        const createData = { term, definition, autoAnnotateEnabled };
        const forcedId = toObjectIdIfValid(testTargetId);
        if (forcedId) {
            createData._id = forcedId;
            const existed = await ProductionDictionaryModel.findById(forcedId);
            if (existed) {
                return { id: sanitizeId(existed._id) };
            }
        }
        const duplicated = await checkDuplicateDictionaryTerm(ProductionDictionaryModel, term);
        if (duplicated) {
            const error = new Error('Thuật ngữ đã tồn tại trong từ điển production.');
            error.status = 409;
            throw error;
        }
        const createdDoc = await ProductionDictionaryModel.create(createData);
        let autoAnnotationSync = null;
        if (autoAnnotateEnabled) {
            autoAnnotationSync = await syncDictionaryAutoAnnotationForQuestions({
                questionModel: ProductionQuestionModel,
                dictionaryId: sanitizeId(createdDoc?._id),
                term,
                enabled: true,
            });
        }
        return {
            id: sanitizeId(createdDoc._id),
            autoAnnotationSync,
        };
    }
    if (changeRequest.operation === CHANGE_OPERATION.UPDATE) {
        const bulkPayload = parseDictionaryBulkAutoAnnotatePayload(payload);
        if (bulkPayload) {
            if (!bulkPayload.dictionaryIds.length) {
                const error = new Error('Danh sách thuật ngữ cần cập nhật đang trống.');
                error.status = 400;
                throw error;
            }

            const targetTotal = bulkPayload.totalTargets || bulkPayload.dictionaryIds.length;
            const sourceDictionaryIds = normalizeDictionaryIdList(bulkPayload.dictionaryIds);
            const sourceToProductionId = new Map();

            // Ưu tiên dùng trực tiếp ID đang có trên production, sau đó mới tra bảng map test->production.
            const directMatchedDocs = await ProductionDictionaryModel.find(
                { _id: { $in: sourceDictionaryIds } },
                '_id'
            ).lean();
            const directMatchedIdSet = new Set(
                directMatchedDocs.map((item) => sanitizeId(item?._id)).filter(Boolean)
            );

            sourceDictionaryIds.forEach((sourceId) => {
                if (directMatchedIdSet.has(sourceId)) {
                    sourceToProductionId.set(sourceId, sourceId);
                }
            });

            const unresolvedSourceIds = sourceDictionaryIds.filter(
                (sourceId) => !sourceToProductionId.has(sourceId)
            );
            if (unresolvedSourceIds.length > 0) {
                const mappedRows = await Promise.all(
                    unresolvedSourceIds.map(async (sourceId) => ({
                        sourceId,
                        mappedId: sanitizeId(
                            await getMappedProductionTargetId(CHANGE_MODULE.DICTIONARY, sourceId)
                        ),
                    }))
                );

                const candidateMappedIds = normalizeDictionaryIdList(
                    mappedRows.map((item) => item.mappedId)
                );

                let validMappedIdSet = new Set();
                if (candidateMappedIds.length > 0) {
                    const mappedDocs = await ProductionDictionaryModel.find(
                        { _id: { $in: candidateMappedIds } },
                        '_id'
                    ).lean();
                    validMappedIdSet = new Set(
                        mappedDocs.map((item) => sanitizeId(item?._id)).filter(Boolean)
                    );
                }

                mappedRows.forEach(({ sourceId, mappedId }) => {
                    if (mappedId && validMappedIdSet.has(mappedId)) {
                        sourceToProductionId.set(sourceId, mappedId);
                    }
                });
            }

            // Fallback cuối: map theo thuật ngữ từ snapshot preview.
            // Mục tiêu:
            // - Hỗ trợ request bulk tạo trên server test nhưng ID khác production.
            // - Cho phép "duyệt lại" request cũ mà không cần tạo request mới.
            const stillUnresolvedSourceIds = sourceDictionaryIds.filter(
                (sourceId) => !sourceToProductionId.has(sourceId)
            );
            const resolvedBySnapshotTerm = new Set();
            if (stillUnresolvedSourceIds.length > 0) {
                const previewBeforeItems = parseDictionaryBulkSnapshotItems(changeRequest?.preview?.before?.items);
                const previewAfterItems = parseDictionaryBulkSnapshotItems(changeRequest?.preview?.after?.items);
                const sourceTermById = new Map();
                const previewTerms = new Set();

                [...previewBeforeItems, ...previewAfterItems].forEach((item) => {
                    const sourceId = sanitizeId(item?.id);
                    const normalizedTerm = normalizeDictionaryTerm(item?.term);
                    if (!normalizedTerm) return;

                    previewTerms.add(normalizedTerm);
                    if (sourceId && !sourceTermById.has(sourceId)) {
                        sourceTermById.set(sourceId, normalizedTerm);
                    }
                });

                const requiredTermKeys = Array.from(new Set(
                    [
                        ...stillUnresolvedSourceIds
                            .map((sourceId) => sourceTermById.get(sourceId))
                            .filter(Boolean),
                        ...previewTerms,
                    ]
                ));

                if (requiredTermKeys.length > 0) {
                    const productionTermDocs = await ProductionDictionaryModel.find({}, '_id term').lean();
                    const productionIdByTerm = new Map();

                    productionTermDocs.forEach((doc) => {
                        const normalizedTerm = normalizeDictionaryTerm(doc?.term);
                        const productionId = sanitizeId(doc?._id);
                        if (!normalizedTerm || !productionId) return;
                        if (!productionIdByTerm.has(normalizedTerm)) {
                            productionIdByTerm.set(normalizedTerm, productionId);
                        }
                    });

                    stillUnresolvedSourceIds.forEach((sourceId) => {
                        const normalizedTerm = sourceTermById.get(sourceId);
                        if (!normalizedTerm) return;
                        const mappedId = productionIdByTerm.get(normalizedTerm);
                        if (mappedId) {
                            sourceToProductionId.set(sourceId, mappedId);
                        }
                    });

                    // Lưu thêm các mục map được theo thuật ngữ từ snapshot để hỗ trợ
                    // trường hợp `dictionaryIds` trong payload không trùng `id` của snapshot.
                    requiredTermKeys.forEach((termKey) => {
                        const mappedId = productionIdByTerm.get(termKey);
                        if (mappedId) {
                            resolvedBySnapshotTerm.add(mappedId);
                        }
                    });
                }
            }

            const resolvedProductionIds = Array.from(new Set([
                ...sourceToProductionId.values(),
                ...resolvedBySnapshotTerm,
            ]));
            if (!resolvedProductionIds.length) {
                const error = new Error(
                    'Không tìm thấy thuật ngữ phù hợp trên production để cập nhật tự động chú thích hàng loạt.'
                );
                error.status = 404;
                throw error;
            }

            const matchedDocs = await ProductionDictionaryModel.find(
                { _id: { $in: resolvedProductionIds } },
                '_id term autoAnnotateEnabled'
            ).lean();
            const changedDocs = matchedDocs.filter(
                (item) => Boolean(item?.autoAnnotateEnabled) !== bulkPayload.enabled
            );
            const changedDictionaryIds = changedDocs
                .map((item) => sanitizeId(item?._id))
                .filter(Boolean);

            let autoAnnotationSync = {
                dictionaryCount: 0,
                scannedQuestions: 0,
                updatedQuestions: 0,
                addedAnnotations: 0,
                removedAnnotations: 0,
            };

            if (changedDictionaryIds.length > 0) {
                await ProductionDictionaryModel.updateMany(
                    { _id: { $in: changedDictionaryIds } },
                    { $set: { autoAnnotateEnabled: bulkPayload.enabled, updatedAt: new Date() } }
                );

                const changedAfterDocs = await ProductionDictionaryModel.find(
                    { _id: { $in: changedDictionaryIds } },
                    '_id term autoAnnotateEnabled'
                ).lean();

                // Gom toàn bộ thuật ngữ cần đổi để chạy đồng bộ chú thích trong một lần.
                autoAnnotationSync = await syncBulkDictionaryAutoAnnotationForQuestions({
                    questionModel: ProductionQuestionModel,
                    dictionaries: changedAfterDocs.map((item) => ({
                        dictionaryId: sanitizeId(item?._id),
                        term: item?.term || '',
                        enabled: Boolean(item?.autoAnnotateEnabled),
                    })),
                });
            }

            return {
                action: DICTIONARY_BULK_AUTO_ANNOTATE_ACTION,
                enabled: bulkPayload.enabled,
                totalTargets: targetTotal,
                resolvedTargets: sourceToProductionId.size,
                changedCount: changedDictionaryIds.length,
                skippedCount: Math.max(0, targetTotal - changedDictionaryIds.length),
                changedDictionaryIds,
                autoAnnotationSync,
            };
        }
    }
    const productionTargetId = await resolveProductionTargetIdForApply(changeRequest);
    changeRequest.targetId = productionTargetId;
    if (changeRequest.operation === CHANGE_OPERATION.UPDATE) {
        const beforeDoc = await ProductionDictionaryModel.findById(toObjectIdIfValid(productionTargetId));
        if (!beforeDoc) {
            const error = new Error('Không tìm thấy dictionary trên production để cập nhật.');
            error.status = 404;
            throw error;
        }
        const updateData = {};
        if (Object.prototype.hasOwnProperty.call(payload, 'term')) {
            const term = normalizeDictionaryTerm(payload.term);
            if (!term) {
                const error = new Error('Thuật ngữ không được để trống.');
                error.status = 400;
                throw error;
            }
            const duplicated = await checkDuplicateDictionaryTerm(
                ProductionDictionaryModel,
                term,
                productionTargetId
            );
            if (duplicated) {
                const error = new Error('Thuật ngữ đã tồn tại trong từ điển production.');
                error.status = 409;
                throw error;
            }
            updateData.term = term;
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'definition')) {
            const definition = normalizeDictionaryDefinition(payload.definition);
            if (!definition) {
                const error = new Error('Định nghĩa không được để trống.');
                error.status = 400;
                throw error;
            }
            updateData.definition = definition;
        }
        const hasAutoAnnotateFlag = Object.prototype.hasOwnProperty.call(payload, 'autoAnnotateEnabled');
        if (hasAutoAnnotateFlag) {
            updateData.autoAnnotateEnabled = Boolean(payload.autoAnnotateEnabled);
        }
        const updatedDoc = await ProductionDictionaryModel.findByIdAndUpdate(
            toObjectIdIfValid(productionTargetId),
            updateData,
            { new: true }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy dictionary trên production để cập nhật.');
            error.status = 404;
            throw error;
        }
        const beforeTerm = normalizeDictionaryTerm(beforeDoc?.term);
        const afterTerm = normalizeDictionaryTerm(updatedDoc?.term);
        const termChanged = beforeTerm !== afterTerm;
        const beforeAutoAnnotateEnabled = Boolean(beforeDoc?.autoAnnotateEnabled);
        const afterAutoAnnotateEnabled = Boolean(updatedDoc?.autoAnnotateEnabled);
        let autoAnnotationSync = null;
        if (
            hasAutoAnnotateFlag
            || (termChanged && (beforeAutoAnnotateEnabled || afterAutoAnnotateEnabled))
        ) {
            autoAnnotationSync = await syncDictionaryAutoAnnotationForQuestions({
                questionModel: ProductionQuestionModel,
                dictionaryId: productionTargetId,
                term: afterTerm,
                enabled: afterAutoAnnotateEnabled,
            });
        }
        return {
            id: sanitizeId(updatedDoc._id),
            autoAnnotationSync,
        };
    }
    if (changeRequest.operation === CHANGE_OPERATION.DELETE) {
        const deletedDoc = await ProductionDictionaryModel.findByIdAndDelete(toObjectIdIfValid(productionTargetId));
        if (!deletedDoc) {
            const error = new Error('Không tìm thấy dictionary trên production để xóa.');
            error.status = 404;
            throw error;
        }
        const linkedAnnotationCleanup = await cleanupDictionaryReferencesByModels({
            questionModel: getProductionQuestionModel(),
            essayModel: getProductionEssayModel(),
            dictionaryId: productionTargetId,
        });
        return {
            id: sanitizeId(deletedDoc._id),
            linkedAnnotationCleanup,
        };
    }
    const error = new Error('Loại thao tác dictionary không được hỗ trợ.');
    error.status = 400;
    throw error;
};

const checkDuplicateTopicNameOnProduction = async (TopicModel, category, topicName, excludeId = '') => {
    const normalizedCategory = sanitizeId(category);
    const normalizedTopicName = normalizeTopicName(topicName);
    if (!normalizedCategory || !normalizedTopicName) return false;

    const query = {
        category: normalizedCategory,
        topicName: { $regex: createFlexibleRegex(normalizedTopicName) },
    };

    const normalizedExcludeId = sanitizeId(excludeId);
    if (normalizedExcludeId) {
        query._id = { $ne: normalizedExcludeId };
    }

    const exists = await TopicModel.exists(query);
    return Boolean(exists);
};

const findProductionTopicIdByTestTopicId = async (testTopicId) => {
    const normalizedTestTopicId = sanitizeId(testTopicId);
    if (!normalizedTestTopicId) return '';

    const ProductionTopicModel = getProductionTopicModel();
    if (await existsById(ProductionTopicModel, normalizedTestTopicId)) {
        return normalizedTestTopicId;
    }

    const mappedProductionTopicId = sanitizeId(
        await getMappedProductionTargetId(CHANGE_MODULE.TOPIC, normalizedTestTopicId)
    );
    if (mappedProductionTopicId && await existsById(ProductionTopicModel, mappedProductionTopicId)) {
        return mappedProductionTopicId;
    }

    const StagingTopicModel = getStagingTopicModel();
    const stagingTopicDoc = await StagingTopicModel.findById(
        toObjectIdIfValid(normalizedTestTopicId),
        'topicName category'
    ).lean();

    if (stagingTopicDoc?.topicName && stagingTopicDoc?.category) {
        const productionTopicDoc = await ProductionTopicModel.findOne({
            category: sanitizeId(stagingTopicDoc.category),
            topicName: { $regex: createFlexibleRegex(sanitizeId(stagingTopicDoc.topicName)) },
        }).sort({ updatedAt: -1 });

        const foundProductionTopicId = sanitizeId(productionTopicDoc?._id);
        if (foundProductionTopicId) {
            await upsertChangeTargetMap({
                module: CHANGE_MODULE.TOPIC,
                productionTargetId: foundProductionTopicId,
                testTargetId: normalizedTestTopicId,
            });
            return foundProductionTopicId;
        }
    }

    const ChangeRequest = getChangeRequestModel();
    const blockingCreateRequest = await ChangeRequest.findOne({
        module: CHANGE_MODULE.TOPIC,
        operation: CHANGE_OPERATION.CREATE,
        $or: [
            { 'staging.testTargetId': normalizedTestTopicId },
            { targetId: normalizedTestTopicId },
        ],
        status: { $in: [CHANGE_STATUS.PENDING, CHANGE_STATUS.APPROVED, CHANGE_STATUS.FAILED] },
    }).sort({ createdAt: -1 });

    if (blockingCreateRequest) {
        const error = new Error(
            `Chủ đề trên production chưa sẵn sàng. Hãy xử lý xong request CREATE (${blockingCreateRequest.requestId}) trước.`
        );
        error.status = 409;
        throw error;
    }

    const rejectedCreateRequest = await ChangeRequest.findOne({
        module: CHANGE_MODULE.TOPIC,
        operation: CHANGE_OPERATION.CREATE,
        $or: [
            { 'staging.testTargetId': normalizedTestTopicId },
            { targetId: normalizedTestTopicId },
        ],
        status: CHANGE_STATUS.REJECTED,
    }).sort({ createdAt: -1 });

    if (rejectedCreateRequest) {
        const error = new Error('Không thể áp dụng bài học vì chủ đề liên quan đã bị từ chối đồng bộ production.');
        error.status = 409;
        throw error;
    }

    return '';
};

const parseLessonOrder = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const parsed = Number.parseInt(value, 10);
    if (!Number.isInteger(parsed)) return null;
    return parsed;
};

const checkDuplicateLessonNameOnProduction = async (LessonModel, topicId, lessonName, excludeId = '') => {
    const normalizedTopicId = sanitizeId(topicId);
    const normalizedLessonName = normalizeLessonName(lessonName);
    if (!normalizedTopicId || !normalizedLessonName) return false;

    const query = {
        topicId: normalizedTopicId,
        lessonName: { $regex: createFlexibleRegex(normalizedLessonName) },
    };

    const normalizedExcludeId = sanitizeId(excludeId);
    if (normalizedExcludeId) {
        query._id = { $ne: normalizedExcludeId };
    }

    const exists = await LessonModel.exists(query);
    return Boolean(exists);
};

const checkDuplicateLessonOrderOnProduction = async (LessonModel, topicId, order, excludeId = '') => {
    const normalizedTopicId = sanitizeId(topicId);
    const normalizedOrder = parseLessonOrder(order);
    if (!normalizedTopicId || normalizedOrder === null) return false;

    const query = {
        topicId: normalizedTopicId,
        order: normalizedOrder,
    };

    const normalizedExcludeId = sanitizeId(excludeId);
    if (normalizedExcludeId) {
        query._id = { $ne: normalizedExcludeId };
    }

    const exists = await LessonModel.exists(query);
    return Boolean(exists);
};

const checkDuplicateAnnouncementTitleOnProduction = async (AnnouncementModel, title, excludeId = '') => {
    const normalizedTitle = normalizeQuestionContent(title);
    if (!normalizedTitle) return false;

    const query = {
        title: { $regex: createFlexibleRegex(normalizedTitle) },
    };

    const normalizedExcludeId = sanitizeId(excludeId);
    if (normalizedExcludeId) {
        query._id = { $ne: normalizedExcludeId };
    }

    const exists = await AnnouncementModel.exists(query);
    return Boolean(exists);
};

const checkDuplicateBannerTitleOnProduction = async (BannerModel, title, excludeId = '') => {
    const normalizedTitle = normalizeBannerTitle(title);
    if (!normalizedTitle) return false;

    const query = {
        title: { $regex: createFlexibleRegex(normalizedTitle) },
    };
    const normalizedExcludeId = sanitizeId(excludeId);
    if (normalizedExcludeId) {
        query._id = { $ne: normalizedExcludeId };
    }

    const exists = await BannerModel.exists(query);
    return Boolean(exists);
};

const checkDuplicateVideoAdTitleOnProduction = async (VideoAdModel, title, excludeId = '') => {
    const normalizedTitle = normalizeVideoAdTitle(title);
    if (!normalizedTitle) return false;

    const query = {
        title: { $regex: createFlexibleRegex(normalizedTitle) },
    };
    const normalizedExcludeId = sanitizeId(excludeId);
    if (normalizedExcludeId) {
        query._id = { $ne: normalizedExcludeId };
    }

    const exists = await VideoAdModel.exists(query);
    return Boolean(exists);
};

const applyTopicChange = async (changeRequest) => {
    const ProductionTopicModel = getProductionTopicModel();
    const ProductionLessonModel = getProductionLessonModel();
    const payload = sanitizePayloadObject(changeRequest.payload);
    const requestCategory = sanitizeId(changeRequest.category || payload.category);
    const testTargetId = getRequestTestTargetId(changeRequest);

    if (changeRequest.operation === CHANGE_OPERATION.CREATE) {
        const topicName = normalizeTopicName(payload.topicName);
        if (!requestCategory) {
            const error = new Error('Yêu cầu cho topic thiếu category.');
            error.status = 400;
            throw error;
        }
        if (!topicName) {
            const error = new Error('Tên chủ đề không được để trống.');
            error.status = 400;
            throw error;
        }

        const duplicated = await checkDuplicateTopicNameOnProduction(
            ProductionTopicModel,
            requestCategory,
            topicName
        );
        if (duplicated) {
            const error = new Error(`Tên chủ đề "${topicName}" đã tồn tại.`);
            error.status = 400;
            throw error;
        }

        const createData = {
            topicName,
            category: requestCategory,
            description: payload.description || '',
        };

        const forcedId = toObjectIdIfValid(testTargetId);
        if (forcedId) {
            createData._id = forcedId;
            const existed = await ProductionTopicModel.findById(forcedId);
            if (existed) {
                return { id: sanitizeId(existed._id) };
            }
        }

        const createdDoc = await ProductionTopicModel.create(createData);
        return { id: sanitizeId(createdDoc._id) };
    }

    const productionTargetId = await resolveProductionTargetIdForApply(changeRequest);
    changeRequest.targetId = productionTargetId;

    if (changeRequest.operation === CHANGE_OPERATION.UPDATE) {
        const beforeDoc = await ProductionTopicModel.findById(toObjectIdIfValid(productionTargetId), 'category topicName');
        if (!beforeDoc) {
            const error = new Error('Không tìm thấy topic trên production để cập nhật.');
            error.status = 404;
            throw error;
        }

        const updateData = {};
        if (Object.prototype.hasOwnProperty.call(payload, 'topicName')) {
            const topicName = normalizeTopicName(payload.topicName);
            if (!topicName) {
                const error = new Error('Tên chủ đề không được để trống.');
                error.status = 400;
                throw error;
            }

            const category = sanitizeId(payload.category || changeRequest.category || beforeDoc.category);
            const duplicated = await checkDuplicateTopicNameOnProduction(
                ProductionTopicModel,
                category,
                topicName,
                productionTargetId
            );
            if (duplicated) {
                const error = new Error(`Tên chủ đề "${topicName}" đã tồn tại.`);
                error.status = 400;
                throw error;
            }
            updateData.topicName = topicName;
        }

        if (Object.prototype.hasOwnProperty.call(payload, 'description')) {
            updateData.description = payload.description || '';
        }

        const category = sanitizeId(payload.category || changeRequest.category || beforeDoc.category);
        if (category) {
            updateData.category = category;
        }

        const updatedDoc = await ProductionTopicModel.findByIdAndUpdate(
            toObjectIdIfValid(productionTargetId),
            updateData,
            { new: true }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy topic trên production để cập nhật.');
            error.status = 404;
            throw error;
        }

        return { id: sanitizeId(updatedDoc._id) };
    }

    if (changeRequest.operation === CHANGE_OPERATION.DELETE) {
        const productionTopicObjectId = toObjectIdIfValid(productionTargetId);
        if (!productionTopicObjectId) {
            const error = new Error('ID chủ đề trên production không hợp lệ.');
            error.status = 400;
            throw error;
        }

        const topicDoc = await ProductionTopicModel.findById(productionTopicObjectId, '_id');
        if (!topicDoc) {
            const error = new Error('Không tìm thấy topic trên production để xóa.');
            error.status = 404;
            throw error;
        }

        // Xóa toàn bộ bài học thuộc chủ đề trước để không để lại dữ liệu mồ côi.
        const deletedLessonResult = await ProductionLessonModel.deleteMany({ topicId: productionTopicObjectId });
        const deletedDoc = await ProductionTopicModel.findByIdAndDelete(productionTopicObjectId);
        if (!deletedDoc) {
            const error = new Error('Không tìm thấy topic trên production để xóa.');
            error.status = 404;
            throw error;
        }

        return {
            id: sanitizeId(deletedDoc._id),
            deletedLessonCount: Number(deletedLessonResult?.deletedCount || 0),
        };
    }

    const error = new Error('Loại thao tác topic không được hỗ trợ.');
    error.status = 400;
    throw error;
};

const applyLessonChange = async (changeRequest) => {
    const ProductionLessonModel = getProductionLessonModel();
    const payload = sanitizePayloadObject(changeRequest.payload);
    const requestCategory = sanitizeId(changeRequest.category || payload.category);
    const testTargetId = getRequestTestTargetId(changeRequest);

    if (changeRequest.operation === CHANGE_OPERATION.CREATE) {
        const lessonName = normalizeLessonName(payload.lessonName);
        const productionTopicId = await findProductionTopicIdByTestTopicId(payload.topicId);

        if (!requestCategory || !productionTopicId) {
            const error = new Error('Thiếu category hoặc topicId để tạo bài học trên production.');
            error.status = 400;
            throw error;
        }
        if (!lessonName) {
            const error = new Error('Tên bài học không được để trống.');
            error.status = 400;
            throw error;
        }

        const duplicatedName = await checkDuplicateLessonNameOnProduction(
            ProductionLessonModel,
            productionTopicId,
            lessonName
        );
        if (duplicatedName) {
            const error = new Error(`Tên bài học "${lessonName}" đã tồn tại.`);
            error.status = 400;
            throw error;
        }

        const normalizedOrder = parseLessonOrder(payload.order);
        let finalOrder = normalizedOrder;
        if (finalOrder === null) {
            const lastLesson = await ProductionLessonModel.findOne({ topicId: productionTopicId }).sort({ order: -1 });
            finalOrder = Number.isInteger(lastLesson?.order) ? lastLesson.order + 1 : 1;
        }

        const duplicatedOrder = await checkDuplicateLessonOrderOnProduction(
            ProductionLessonModel,
            productionTopicId,
            finalOrder
        );
        if (duplicatedOrder) {
            const error = new Error(`Thứ tự ${finalOrder} đã được sử dụng bởi bài học khác.`);
            error.status = 400;
            throw error;
        }

        const createData = {
            lessonName,
            order: finalOrder,
            topicId: productionTopicId,
            category: requestCategory,
            description: payload.description || '',
            content: normalizeHtmlContent(payload.content || ''),
            imageUrl: payload.imageUrl || '',
        };

        const forcedId = toObjectIdIfValid(testTargetId);
        if (forcedId) {
            createData._id = forcedId;
            const existed = await ProductionLessonModel.findById(forcedId);
            if (existed) {
                return { id: sanitizeId(existed._id) };
            }
        }

        const createdDoc = await ProductionLessonModel.create(createData);
        return { id: sanitizeId(createdDoc._id) };
    }

    const productionTargetId = await resolveProductionTargetIdForApply(changeRequest);
    changeRequest.targetId = productionTargetId;

    if (changeRequest.operation === CHANGE_OPERATION.UPDATE) {
        const beforeDoc = await ProductionLessonModel.findById(
            toObjectIdIfValid(productionTargetId),
            'topicId category'
        );
        if (!beforeDoc) {
            const error = new Error('Không tìm thấy lesson trên production để cập nhật.');
            error.status = 404;
            throw error;
        }

        const updateData = {};

        const nextTopicTestId = sanitizeId(payload.topicId || beforeDoc.topicId);
        const nextTopicId = await findProductionTopicIdByTestTopicId(nextTopicTestId);
        if (!nextTopicId) {
            const error = new Error('Không tìm thấy chủ đề trên production để cập nhật bài học.');
            error.status = 404;
            throw error;
        }
        updateData.topicId = nextTopicId;

        if (Object.prototype.hasOwnProperty.call(payload, 'lessonName')) {
            const lessonName = normalizeLessonName(payload.lessonName);
            if (!lessonName) {
                const error = new Error('Tên bài học không được để trống.');
                error.status = 400;
                throw error;
            }

            const duplicatedName = await checkDuplicateLessonNameOnProduction(
                ProductionLessonModel,
                nextTopicId,
                lessonName,
                productionTargetId
            );
            if (duplicatedName) {
                const error = new Error(`Tên bài học "${lessonName}" đã tồn tại.`);
                error.status = 400;
                throw error;
            }
            updateData.lessonName = lessonName;
        }

        if (Object.prototype.hasOwnProperty.call(payload, 'description')) {
            updateData.description = payload.description || '';
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'content')) {
            updateData.content = normalizeHtmlContent(payload.content || '');
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'imageUrl')) {
            updateData.imageUrl = payload.imageUrl || '';
        }

        if (Object.prototype.hasOwnProperty.call(payload, 'order')) {
            const normalizedOrder = parseLessonOrder(payload.order);
            if (normalizedOrder === null) {
                const error = new Error('Thứ tự bài học không hợp lệ.');
                error.status = 400;
                throw error;
            }

            const duplicatedOrder = await checkDuplicateLessonOrderOnProduction(
                ProductionLessonModel,
                nextTopicId,
                normalizedOrder,
                productionTargetId
            );
            if (duplicatedOrder) {
                const error = new Error(`Thứ tự ${normalizedOrder} đã được sử dụng bởi bài học khác.`);
                error.status = 400;
                throw error;
            }
            updateData.order = normalizedOrder;
        }

        const category = sanitizeId(payload.category || changeRequest.category || beforeDoc.category);
        if (category) {
            updateData.category = category;
        }

        const updatedDoc = await ProductionLessonModel.findByIdAndUpdate(
            toObjectIdIfValid(productionTargetId),
            updateData,
            { new: true }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy lesson trên production để cập nhật.');
            error.status = 404;
            throw error;
        }

        return { id: sanitizeId(updatedDoc._id) };
    }

    if (changeRequest.operation === CHANGE_OPERATION.DELETE) {
        const deletedDoc = await ProductionLessonModel.findByIdAndDelete(toObjectIdIfValid(productionTargetId));
        if (!deletedDoc) {
            const error = new Error('Không tìm thấy lesson trên production để xóa.');
            error.status = 404;
            throw error;
        }

        return { id: sanitizeId(deletedDoc._id) };
    }

    const error = new Error('Loại thao tác lesson không được hỗ trợ.');
    error.status = 400;
    throw error;
};

const checkDuplicateExamNameOnProduction = async (ExamModel, category, type, name, excludeId = '') => {
    const normalizedCategory = sanitizeId(category);
    const normalizedType = normalizeExamType(type, 'multiple-choice');
    const normalizedName = normalizeExamName(name);
    if (!normalizedCategory || !normalizedName) return false;

    const query = {
        category: normalizedCategory,
        type: normalizedType,
        name: { $regex: createFlexibleRegex(normalizedName) },
    };
    const normalizedExcludeId = sanitizeId(excludeId);
    if (normalizedExcludeId) {
        query._id = { $ne: normalizedExcludeId };
    }

    const exists = await ExamModel.exists(query);
    return Boolean(exists);
};

const findProductionQuestionTargetIdByComparableContent = async ({ examType, questionId, category }) => {
    const normalizedExamType = normalizeExamType(examType, 'multiple-choice');
    const normalizedQuestionId = sanitizeId(questionId);
    const normalizedCategory = sanitizeId(category);
    const questionObjectId = toObjectIdIfValid(normalizedQuestionId);
    if (!normalizedQuestionId || !normalizedCategory || !questionObjectId) {
        return '';
    }

    if (normalizedExamType === 'essay') {
        const StagingEssayModel = getStagingEssayModel();
        const ProductionEssayModel = getProductionEssayModel();
        const stagingEssay = await StagingEssayModel.findById(questionObjectId, 'category content').lean();
        if (!stagingEssay) return '';
        if (sanitizeId(stagingEssay?.category) !== normalizedCategory) return '';

        const sourceContent = decodeTextWithAnnotationMarkup(stagingEssay?.content || '').text;
        const sourceContentKey = normalizeComparableContent(sourceContent);
        if (!sourceContentKey) return '';

        const productionCandidates = await ProductionEssayModel.find(
            { category: normalizedCategory },
            '_id content updatedAt'
        ).sort({ updatedAt: -1 }).lean();

        const matchedCandidate = productionCandidates.find((candidate) => {
            const candidateContent = decodeTextWithAnnotationMarkup(candidate?.content || '').text;
            return normalizeComparableContent(candidateContent) === sourceContentKey;
        });

        return sanitizeId(matchedCandidate?._id);
    }

    const StagingQuestionModel = getStagingQuestionModel();
    const ProductionQuestionModel = getProductionQuestionModel();
    const stagingQuestion = await StagingQuestionModel.findById(
        questionObjectId,
        'category content options'
    ).lean();
    if (!stagingQuestion) return '';
    if (sanitizeId(stagingQuestion?.category) !== normalizedCategory) return '';

    const sourceContent = decodeTextWithAnnotationMarkup(stagingQuestion?.content || '').text;
    const duplicateDecision = await checkDuplicateQuestionOnProduction(
        ProductionQuestionModel,
        normalizedCategory,
        sourceContent,
        stagingQuestion?.options || []
    );
    if (duplicateDecision.action === DUPLICATE_ACTION.CREATE) return '';

    return sanitizeId(duplicateDecision.targetId);
};

const resolveProductionQuestionTargetIdForExam = async ({ examType, questionId, category }) => {
    const normalizedCategory = sanitizeId(category);
    const normalizedQuestionId = sanitizeId(questionId);
    const normalizedExamType = normalizeExamType(examType, 'multiple-choice');
    if (!normalizedCategory || !normalizedQuestionId) {
        const error = new Error('Thiếu thông tin câu hỏi để đồng bộ bộ đề lên production.');
        error.status = 400;
        throw error;
    }

    const questionModule = normalizedExamType === 'essay' ? CHANGE_MODULE.ESSAY : CHANGE_MODULE.QUESTION;
    const productionQuestionModel = normalizedExamType === 'essay'
        ? getProductionEssayModel()
        : getProductionQuestionModel();

    const findCandidateOnProduction = async (candidateId) => {
        const objectId = toObjectIdIfValid(candidateId);
        if (!objectId) return '';

        const doc = await productionQuestionModel.findById(objectId, 'category');
        if (!doc) return '';
        if (sanitizeId(doc.category) !== normalizedCategory) return '';
        return sanitizeId(doc._id);
    };

    const directId = await findCandidateOnProduction(normalizedQuestionId);
    if (directId) return directId;

    const mappedId = sanitizeId(await getMappedProductionTargetId(questionModule, normalizedQuestionId));
    if (mappedId) {
        const resolvedMappedId = await findCandidateOnProduction(mappedId);
        if (resolvedMappedId) return resolvedMappedId;
    }

    const ChangeRequest = getChangeRequestModel();
    const latestAppliedCreate = await ChangeRequest.findOne({
        module: questionModule,
        operation: CHANGE_OPERATION.CREATE,
        $or: [
            { 'staging.testTargetId': normalizedQuestionId },
            { targetId: normalizedQuestionId },
        ],
        status: CHANGE_STATUS.APPLIED,
    }).sort({ createdAt: -1 });

    const appliedProductionId = sanitizeId(
        latestAppliedCreate?.apply?.applyResult?.id
        || latestAppliedCreate?.apply?.applyResult?._id
    );
    if (appliedProductionId) {
        const resolvedAppliedId = await findCandidateOnProduction(appliedProductionId);
        if (resolvedAppliedId) return resolvedAppliedId;
    }

    // Fallback theo nội dung để xử lý dữ liệu cũ có mapping thiếu
    // hoặc trường hợp `_id` test khác `_id` production nhưng câu hỏi tương đương.
    const fallbackByComparableContent = await findProductionQuestionTargetIdByComparableContent({
        examType: normalizedExamType,
        questionId: normalizedQuestionId,
        category: normalizedCategory,
    });
    if (fallbackByComparableContent) {
        const resolvedFallbackId = await findCandidateOnProduction(fallbackByComparableContent);
        if (resolvedFallbackId) return resolvedFallbackId;
    }

    const blockingCreateRequest = await ChangeRequest.findOne({
        module: questionModule,
        operation: CHANGE_OPERATION.CREATE,
        $or: [
            { 'staging.testTargetId': normalizedQuestionId },
            { targetId: normalizedQuestionId },
        ],
        status: { $in: [CHANGE_STATUS.PENDING, CHANGE_STATUS.APPROVED, CHANGE_STATUS.FAILED] },
    }).sort({ createdAt: -1 });
    if (blockingCreateRequest) {
        const moduleLabel = questionModule === CHANGE_MODULE.ESSAY ? 'bài tự luận' : 'câu hỏi trắc nghiệm';
        const error = new Error(
            `Không thể đồng bộ bộ đề vì ${moduleLabel} chưa sẵn sàng trên production. Hãy xử lý xong request CREATE (${blockingCreateRequest.requestId}) trước.`
        );
        error.status = 409;
        throw error;
    }

    const rejectedCreateRequest = await ChangeRequest.findOne({
        module: questionModule,
        operation: CHANGE_OPERATION.CREATE,
        $or: [
            { 'staging.testTargetId': normalizedQuestionId },
            { targetId: normalizedQuestionId },
        ],
        status: CHANGE_STATUS.REJECTED,
    }).sort({ createdAt: -1 });
    if (rejectedCreateRequest) {
        const moduleLabel = questionModule === CHANGE_MODULE.ESSAY ? 'bài tự luận' : 'câu hỏi trắc nghiệm';
        const error = new Error(
            `Không thể đồng bộ bộ đề vì ${moduleLabel} đã bị từ chối đồng bộ production trước đó (request ${rejectedCreateRequest.requestId}).`
        );
        error.status = 409;
        throw error;
    }

    const error = new Error('Không tìm thấy câu hỏi tương ứng trên production để đồng bộ bộ đề.');
    error.status = 404;
    throw error;
};

const mapExamQuestionsToProduction = async ({ examType, category, questions = [] }) => {
    const normalizedExamType = normalizeExamType(examType, 'multiple-choice');
    const normalizedCategory = sanitizeId(category);
    const normalizedQuestions = normalizeExamQuestions(questions);
    const resolvedIds = new Set();
    const mappedQuestions = [];

    for (const item of normalizedQuestions) {
        const resolvedProductionQuestionId = await resolveProductionQuestionTargetIdForExam({
            examType: normalizedExamType,
            questionId: item.questionId,
            category: normalizedCategory,
        });
        if (resolvedIds.has(resolvedProductionQuestionId)) {
            const error = new Error('Danh sách câu hỏi của bộ đề bị trùng sau khi ánh xạ sang production.');
            error.status = 400;
            throw error;
        }
        resolvedIds.add(resolvedProductionQuestionId);

        const questionObjectId = toObjectIdIfValid(resolvedProductionQuestionId);
        if (!questionObjectId) {
            const error = new Error('Không thể chuẩn hóa questionId production cho bộ đề.');
            error.status = 400;
            throw error;
        }
        mappedQuestions.push({
            order: item.order,
            questionId: questionObjectId,
        });
    }

    const productionQuestionModel = normalizedExamType === 'essay'
        ? getProductionEssayModel()
        : getProductionQuestionModel();
    const mappedQuestionIds = mappedQuestions.map((item) => item.questionId);
    const questionDocs = await productionQuestionModel.find(
        { _id: { $in: mappedQuestionIds }, category: normalizedCategory },
        '_id content'
    ).lean();
    if (questionDocs.length !== mappedQuestions.length) {
        const error = new Error('Danh sách câu hỏi của bộ đề không khớp dữ liệu production.');
        error.status = 400;
        throw error;
    }

    // Giữ đúng quy tắc hiện tại của module exam: không cho 2 câu trùng nội dung đã chuẩn hóa.
    const usedContent = new Set();
    for (const doc of questionDocs) {
        const decodedContent = decodeTextWithAnnotationMarkup(doc?.content || '').text;
        const contentKey = normalizeComparableContent(decodedContent);
        if (!contentKey) continue;
        if (usedContent.has(contentKey)) {
            const error = new Error('Danh sách câu hỏi của bộ đề chứa nội dung trùng nhau sau khi chuẩn hóa.');
            error.status = 400;
            throw error;
        }
        usedContent.add(contentKey);
    }

    return mappedQuestions;
};

const applyExamChange = async (changeRequest) => {
    const ProductionExamModel = getProductionExamModel();
    const payload = sanitizePayloadObject(changeRequest.payload);
    const testTargetId = getRequestTestTargetId(changeRequest);

    if (changeRequest.operation === CHANGE_OPERATION.CREATE) {
        const category = sanitizeId(changeRequest.category || payload.category);
        const examType = normalizeExamType(payload.type, 'multiple-choice');
        const examName = normalizeExamName(payload.name);
        const examTime = normalizeExamTime(payload.time, 7200);
        if (!category) {
            const error = new Error('Thiếu category để tạo bộ đề trên production.');
            error.status = 400;
            throw error;
        }
        if (!examName) {
            const error = new Error('Tên bộ đề không được để trống.');
            error.status = 400;
            throw error;
        }

        const duplicatedExamName = await checkDuplicateExamNameOnProduction(
            ProductionExamModel,
            category,
            examType,
            examName
        );
        if (duplicatedExamName) {
            const error = new Error('Tên bộ đề đã tồn tại trên production.');
            error.status = 409;
            throw error;
        }

        const mappedQuestions = await mapExamQuestionsToProduction({
            examType,
            category,
            questions: payload.questions || [],
        });

        const createData = {
            name: examName,
            category,
            type: examType,
            time: examTime,
            questions: mappedQuestions,
        };

        const forcedId = toObjectIdIfValid(testTargetId);
        if (forcedId) {
            createData._id = forcedId;
            const existed = await ProductionExamModel.findById(forcedId);
            if (existed) {
                return { id: sanitizeId(existed._id) };
            }
        }

        const createdDoc = await ProductionExamModel.create(createData);
        return { id: sanitizeId(createdDoc._id) };
    }

    const productionTargetId = await resolveProductionTargetIdForApply(changeRequest);
    if (productionTargetId) {
        changeRequest.targetId = productionTargetId;
    }

    if (changeRequest.operation === CHANGE_OPERATION.UPDATE) {
        const beforeDoc = await ProductionExamModel.findById(toObjectIdIfValid(productionTargetId)).lean();
        if (!beforeDoc) {
            const error = new Error('Không tìm thấy bộ đề trên production để cập nhật.');
            error.status = 404;
            throw error;
        }

        const nextCategory = sanitizeId(payload.category || changeRequest.category || beforeDoc.category);
        const nextType = normalizeExamType(payload.type, normalizeExamType(beforeDoc.type, 'multiple-choice'));
        const nextName = normalizeExamName(payload.name || beforeDoc.name);
        const nextTime = normalizeExamTime(payload.time, beforeDoc.time || 7200);
        const sourceQuestions = Object.prototype.hasOwnProperty.call(payload, 'questions')
            ? (payload.questions || [])
            : (beforeDoc.questions || []);

        if (!nextCategory) {
            const error = new Error('Thiếu category để cập nhật bộ đề trên production.');
            error.status = 400;
            throw error;
        }
        if (!nextName) {
            const error = new Error('Tên bộ đề không được để trống.');
            error.status = 400;
            throw error;
        }

        const duplicatedExamName = await checkDuplicateExamNameOnProduction(
            ProductionExamModel,
            nextCategory,
            nextType,
            nextName,
            productionTargetId
        );
        if (duplicatedExamName) {
            const error = new Error('Tên bộ đề đã tồn tại trên production.');
            error.status = 409;
            throw error;
        }

        const mappedQuestions = await mapExamQuestionsToProduction({
            examType: nextType,
            category: nextCategory,
            questions: sourceQuestions,
        });

        const updatedDoc = await ProductionExamModel.findByIdAndUpdate(
            toObjectIdIfValid(productionTargetId),
            {
                $set: {
                    name: nextName,
                    category: nextCategory,
                    type: nextType,
                    time: nextTime,
                    questions: mappedQuestions,
                },
            },
            { new: true }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy bộ đề trên production để cập nhật.');
            error.status = 404;
            throw error;
        }
        return { id: sanitizeId(updatedDoc._id) };
    }

    if (changeRequest.operation === CHANGE_OPERATION.DELETE) {
        const deletedDoc = await ProductionExamModel.findByIdAndDelete(toObjectIdIfValid(productionTargetId));
        if (!deletedDoc) {
            const error = new Error('Không tìm thấy bộ đề trên production để xóa.');
            error.status = 404;
            throw error;
        }
        return { id: sanitizeId(deletedDoc._id) };
    }

    const error = new Error('Loại thao tác exam không được hỗ trợ.');
    error.status = 400;
    throw error;
};

const applyAnnouncementChange = async (changeRequest) => {
    const ProductionAnnouncementModel = getProductionAnnouncementModel();
    const payload = sanitizePayloadObject(changeRequest.payload);
    const testTargetId = getRequestTestTargetId(changeRequest);
    const reorderUpdates = normalizeAnnouncementPriorityUpdates(payload.priorityUpdates);

    if (changeRequest.operation === CHANGE_OPERATION.CREATE) {
        const normalizedTitle = sanitizeText(payload.title).replace(/\s+/g, ' ');
        const normalizedTargetUrl = sanitizeText(payload.targetUrl);
        if (!normalizedTitle || !normalizedTargetUrl) {
            const error = new Error('Thiếu dữ liệu bắt buộc để tạo announcement trên production.');
            error.status = 400;
            throw error;
        }

        const duplicatedTitle = await checkDuplicateAnnouncementTitleOnProduction(
            ProductionAnnouncementModel,
            normalizedTitle
        );
        if (duplicatedTitle) {
            const error = new Error('Tiêu đề thông báo đã tồn tại trên production.');
            error.status = 409;
            throw error;
        }

        const lastItem = await ProductionAnnouncementModel.findOne().sort({ priority: -1 });
        const nextPriority = lastItem ? (lastItem.priority || 0) + 1 : 1;
        const createData = {
            title: normalizedTitle,
            targetUrl: normalizedTargetUrl,
            type: sanitizeText(payload.type) || 'info',
            isActive: normalizeBoolean(payload.isActive, false),
            priority: Number.isInteger(payload.priority) ? payload.priority : nextPriority,
            startDate: normalizeAnnouncementDate(payload.startDate, new Date()),
            endDate: normalizeAnnouncementDate(payload.endDate, null),
            autoStartExecutedAt: null,
            autoEndExecutedAt: null,
        };

        const forcedId = toObjectIdIfValid(testTargetId);
        if (forcedId) {
            createData._id = forcedId;
            const existed = await ProductionAnnouncementModel.findById(forcedId);
            if (existed) {
                return { id: sanitizeId(existed._id) };
            }
        }

        const createdDoc = await ProductionAnnouncementModel.create(createData);
        const normalizedResult = await normalizeAnnouncementPriorities(ProductionAnnouncementModel);
        return {
            id: sanitizeId(createdDoc._id),
            normalizedCount: normalizedResult.normalizedCount,
        };
    }

    const shouldResolveSingleTarget = !(
        changeRequest.operation === CHANGE_OPERATION.UPDATE && reorderUpdates.length > 0
    );
    const productionTargetId = shouldResolveSingleTarget
        ? await resolveProductionTargetIdForApply(changeRequest)
        : '';
    if (productionTargetId) {
        changeRequest.targetId = productionTargetId;
    }

    if (changeRequest.operation === CHANGE_OPERATION.UPDATE) {
        if (reorderUpdates.length > 0) {
            const bulkOps = [];

            for (const reorderItem of reorderUpdates) {
                const resolvedProductionTargetId = await resolveProductionTargetIdForApply({
                    module: changeRequest.module,
                    targetId: reorderItem.id,
                    staging: { testTargetId: reorderItem.id },
                });
                const targetObjectId = toObjectIdIfValid(resolvedProductionTargetId);
                if (!targetObjectId) {
                    const error = new Error('Không xác định được id production cho request sắp xếp thông báo.');
                    error.status = 400;
                    throw error;
                }

                bulkOps.push({
                    updateOne: {
                        filter: { _id: targetObjectId },
                        update: { $set: { priority: reorderItem.priority } },
                    },
                });
            }

            if (bulkOps.length > 0) {
                await ProductionAnnouncementModel.bulkWrite(bulkOps, { ordered: false });
            }

            const normalizedResult = await normalizeAnnouncementPriorities(ProductionAnnouncementModel);

            return {
                updatedCount: bulkOps.length,
                normalizedCount: normalizedResult.normalizedCount,
            };
        }

        const beforeDoc = await ProductionAnnouncementModel.findById(toObjectIdIfValid(productionTargetId));
        if (!beforeDoc) {
            const error = new Error('Không tìm thấy announcement trên production để cập nhật.');
            error.status = 404;
            throw error;
        }

        const updateData = {};
        if (Object.prototype.hasOwnProperty.call(payload, 'title')) {
            const normalizedTitle = sanitizeText(payload.title).replace(/\s+/g, ' ');
            if (!normalizedTitle) {
                const error = new Error('Tiêu đề thông báo không được để trống.');
                error.status = 400;
                throw error;
            }

            const duplicatedTitle = await checkDuplicateAnnouncementTitleOnProduction(
                ProductionAnnouncementModel,
                normalizedTitle,
                productionTargetId
            );
            if (duplicatedTitle) {
                const error = new Error('Tiêu đề thông báo đã tồn tại trên production.');
                error.status = 409;
                throw error;
            }

            updateData.title = normalizedTitle;
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'targetUrl')) {
            const normalizedTargetUrl = sanitizeText(payload.targetUrl);
            if (!normalizedTargetUrl) {
                const error = new Error('Đường dẫn thông báo là bắt buộc.');
                error.status = 400;
                throw error;
            }
            updateData.targetUrl = normalizedTargetUrl;
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'type')) {
            updateData.type = sanitizeText(payload.type) || beforeDoc.type || 'info';
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'isActive')) {
            updateData.isActive = normalizeBoolean(payload.isActive, Boolean(beforeDoc.isActive));
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'priority')) {
            updateData.priority = Number(payload.priority);
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'startDate')) {
            updateData.startDate = normalizeAnnouncementDate(payload.startDate, beforeDoc.startDate || new Date());
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'endDate')) {
            updateData.endDate = normalizeAnnouncementDate(payload.endDate, null);
        }

        // Reset marker auto nếu thay đổi mốc giờ để cron xử lý lại đúng trạng thái.
        if (Object.prototype.hasOwnProperty.call(updateData, 'startDate')) {
            if (isDifferentDate(beforeDoc.startDate, updateData.startDate)) {
                updateData.autoStartExecutedAt = null;
            }
        }
        if (Object.prototype.hasOwnProperty.call(updateData, 'endDate')) {
            if (isDifferentDate(beforeDoc.endDate, updateData.endDate)) {
                updateData.autoEndExecutedAt = null;
            }
        }

        const updatedDoc = await ProductionAnnouncementModel.findByIdAndUpdate(
            toObjectIdIfValid(productionTargetId),
            updateData,
            { new: true }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy announcement trên production để cập nhật.');
            error.status = 404;
            throw error;
        }
        const normalizedResult = await normalizeAnnouncementPriorities(ProductionAnnouncementModel);
        return {
            id: sanitizeId(updatedDoc._id),
            normalizedCount: normalizedResult.normalizedCount,
        };
    }

    if (changeRequest.operation === CHANGE_OPERATION.DELETE) {
        const deletedDoc = await ProductionAnnouncementModel.findByIdAndDelete(toObjectIdIfValid(productionTargetId));
        if (!deletedDoc) {
            const error = new Error('Không tìm thấy announcement trên production để xóa.');
            error.status = 404;
            throw error;
        }
        const normalizedResult = await normalizeAnnouncementPriorities(ProductionAnnouncementModel);
        return {
            id: sanitizeId(deletedDoc._id),
            normalizedCount: normalizedResult.normalizedCount,
        };
    }

    const error = new Error('Loại thao tác announcement không được hỗ trợ.');
    error.status = 400;
    throw error;
};

const applyBannerChange = async (changeRequest) => {
    const ProductionBannerModel = getProductionBannerModel();
    const payload = sanitizePayloadObject(changeRequest.payload);
    const testTargetId = getRequestTestTargetId(changeRequest);

    if (changeRequest.operation === CHANGE_OPERATION.CREATE) {
        const title = normalizeBannerTitle(payload.title);
        const linkUrl = sanitizeId(payload.linkUrl).trim();
        const imageUrl = sanitizeId(payload.imageUrl).trim();
        if (!title) {
            const error = new Error('Tiêu đề banner không được để trống.');
            error.status = 400;
            throw error;
        }
        if (!linkUrl) {
            const error = new Error('Đường dẫn đích của banner là bắt buộc.');
            error.status = 400;
            throw error;
        }
        if (!imageUrl) {
            const error = new Error('Banner cần có hình ảnh hợp lệ.');
            error.status = 400;
            throw error;
        }

        const duplicated = await checkDuplicateBannerTitleOnProduction(ProductionBannerModel, title);
        if (duplicated) {
            const error = new Error('Tiêu đề banner đã tồn tại trên production.');
            error.status = 409;
            throw error;
        }

        const startDate = normalizeAnnouncementDate(payload.startDate, new Date());
        const endDate = normalizeAnnouncementDate(payload.endDate, null);
        ensureDateRangeValid(startDate, endDate, 'banner');

        const lastItem = await ProductionBannerModel.findOne().sort({ priority: -1 });
        const nextPriority = lastItem ? (lastItem.priority || 0) + 1 : 1;
        const parsedPriority = Number.parseInt(payload.priority, 10);
        const priority = Number.isInteger(parsedPriority) && parsedPriority > 0 ? parsedPriority : nextPriority;

        const createData = {
            title,
            description: sanitizeId(payload.description),
            imageUrl,
            linkUrl,
            isActive: normalizeBoolean(payload.isActive, true),
            priority,
            startDate,
            endDate,
            autoStartExecutedAt: null,
            autoEndExecutedAt: null,
        };

        const forcedId = toObjectIdIfValid(testTargetId);
        if (forcedId) {
            createData._id = forcedId;
            const existed = await ProductionBannerModel.findById(forcedId);
            if (existed) {
                return { id: sanitizeId(existed._id) };
            }
        }

        const createdDoc = await ProductionBannerModel.create(createData);
        return { id: sanitizeId(createdDoc._id) };
    }

    const productionTargetId = await resolveProductionTargetIdForApply(changeRequest);
    if (productionTargetId) {
        changeRequest.targetId = productionTargetId;
    }

    if (changeRequest.operation === CHANGE_OPERATION.UPDATE) {
        const beforeDoc = await ProductionBannerModel.findById(toObjectIdIfValid(productionTargetId));
        if (!beforeDoc) {
            const error = new Error('Không tìm thấy banner trên production để cập nhật.');
            error.status = 404;
            throw error;
        }

        const updateData = {};
        if (Object.prototype.hasOwnProperty.call(payload, 'title')) {
            const title = normalizeBannerTitle(payload.title);
            if (!title) {
                const error = new Error('Tiêu đề banner không được để trống.');
                error.status = 400;
                throw error;
            }
            const duplicated = await checkDuplicateBannerTitleOnProduction(
                ProductionBannerModel,
                title,
                productionTargetId
            );
            if (duplicated) {
                const error = new Error('Tiêu đề banner đã tồn tại trên production.');
                error.status = 409;
                throw error;
            }
            updateData.title = title;
        }

        if (Object.prototype.hasOwnProperty.call(payload, 'description')) {
            updateData.description = sanitizeId(payload.description);
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'imageUrl')) {
            const imageUrl = sanitizeId(payload.imageUrl).trim();
            if (!imageUrl) {
                const error = new Error('Banner cần có hình ảnh hợp lệ.');
                error.status = 400;
                throw error;
            }
            updateData.imageUrl = imageUrl;
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'linkUrl')) {
            const linkUrl = sanitizeId(payload.linkUrl).trim();
            if (!linkUrl) {
                const error = new Error('Đường dẫn đích của banner là bắt buộc.');
                error.status = 400;
                throw error;
            }
            updateData.linkUrl = linkUrl;
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'isActive')) {
            updateData.isActive = normalizeBoolean(payload.isActive, Boolean(beforeDoc.isActive));
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'status') && !Object.prototype.hasOwnProperty.call(payload, 'isActive')) {
            updateData.isActive = sanitizeId(payload.status).toLowerCase() === 'active';
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'priority')) {
            const parsedPriority = Number.parseInt(payload.priority, 10);
            if (!Number.isInteger(parsedPriority) || parsedPriority < 1) {
                const error = new Error('Độ ưu tiên của banner phải là số nguyên lớn hơn hoặc bằng 1.');
                error.status = 400;
                throw error;
            }
            updateData.priority = parsedPriority;
        }

        const hasStartDate = Object.prototype.hasOwnProperty.call(payload, 'startDate');
        const hasEndDate = Object.prototype.hasOwnProperty.call(payload, 'endDate');
        if (hasStartDate) {
            updateData.startDate = normalizeAnnouncementDate(payload.startDate, beforeDoc.startDate || new Date());
        }
        if (hasEndDate) {
            updateData.endDate = normalizeAnnouncementDate(payload.endDate, null);
        }

        const nextStartDate = hasStartDate ? updateData.startDate : beforeDoc.startDate;
        const nextEndDate = hasEndDate ? updateData.endDate : beforeDoc.endDate;
        ensureDateRangeValid(nextStartDate, nextEndDate, 'banner');

        // Khi thay đổi mốc lịch, cần reset cờ auto để cron xử lý đúng chu kỳ tiếp theo.
        if (hasStartDate && isDifferentDate(beforeDoc.startDate, updateData.startDate)) {
            updateData.autoStartExecutedAt = null;
        }
        if (hasEndDate && isDifferentDate(beforeDoc.endDate, updateData.endDate)) {
            updateData.autoEndExecutedAt = null;
        }

        const updatedDoc = await ProductionBannerModel.findByIdAndUpdate(
            toObjectIdIfValid(productionTargetId),
            updateData,
            { new: true }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy banner trên production để cập nhật.');
            error.status = 404;
            throw error;
        }

        return { id: sanitizeId(updatedDoc._id) };
    }

    if (changeRequest.operation === CHANGE_OPERATION.DELETE) {
        const deletedDoc = await ProductionBannerModel.findByIdAndDelete(toObjectIdIfValid(productionTargetId));
        if (!deletedDoc) {
            const error = new Error('Không tìm thấy banner trên production để xóa.');
            error.status = 404;
            throw error;
        }
        return { id: sanitizeId(deletedDoc._id) };
    }

    const error = new Error('Loại thao tác banner không được hỗ trợ.');
    error.status = 400;
    throw error;
};

const applyVideoAdChange = async (changeRequest) => {
    const ProductionVideoAdModel = getProductionVideoAdModel();
    const payload = sanitizePayloadObject(changeRequest.payload);
    const testTargetId = getRequestTestTargetId(changeRequest);

    if (changeRequest.operation === CHANGE_OPERATION.CREATE) {
        const title = normalizeVideoAdTitle(payload.title);
        const linkUrl = sanitizeId(payload.linkUrl).trim();
        const videoUrl = sanitizeId(payload.videoUrl).trim();
        if (!title) {
            const error = new Error('Tiêu đề video ads không được để trống.');
            error.status = 400;
            throw error;
        }
        if (!linkUrl) {
            const error = new Error('Đường dẫn đích của video ads là bắt buộc.');
            error.status = 400;
            throw error;
        }
        if (!videoUrl) {
            const error = new Error('Video ads cần có video hợp lệ.');
            error.status = 400;
            throw error;
        }

        const duplicated = await checkDuplicateVideoAdTitleOnProduction(ProductionVideoAdModel, title);
        if (duplicated) {
            const error = new Error('Tiêu đề video ads đã tồn tại trên production.');
            error.status = 409;
            throw error;
        }

        const startDate = normalizeAnnouncementDate(payload.startDate, new Date());
        const endDate = normalizeAnnouncementDate(payload.endDate, null);
        ensureDateRangeValid(startDate, endDate, 'video ads');

        const lastItem = await ProductionVideoAdModel.findOne().sort({ priority: -1 });
        const nextPriority = lastItem ? (lastItem.priority || 0) + 1 : 1;
        const parsedPriority = Number.parseInt(payload.priority, 10);
        const priority = Number.isInteger(parsedPriority) && parsedPriority > 0 ? parsedPriority : nextPriority;

        const createData = {
            title,
            description: sanitizeId(payload.description),
            videoUrl,
            linkUrl,
            isActive: normalizeBoolean(payload.isActive, true),
            priority,
            startDate,
            endDate,
            autoStartExecutedAt: null,
            autoEndExecutedAt: null,
        };

        const forcedId = toObjectIdIfValid(testTargetId);
        if (forcedId) {
            createData._id = forcedId;
            const existed = await ProductionVideoAdModel.findById(forcedId);
            if (existed) {
                return { id: sanitizeId(existed._id) };
            }
        }

        const createdDoc = await ProductionVideoAdModel.create(createData);
        return { id: sanitizeId(createdDoc._id) };
    }

    const productionTargetId = await resolveProductionTargetIdForApply(changeRequest);
    if (productionTargetId) {
        changeRequest.targetId = productionTargetId;
    }

    if (changeRequest.operation === CHANGE_OPERATION.UPDATE) {
        const beforeDoc = await ProductionVideoAdModel.findById(toObjectIdIfValid(productionTargetId));
        if (!beforeDoc) {
            const error = new Error('Không tìm thấy video ads trên production để cập nhật.');
            error.status = 404;
            throw error;
        }

        const updateData = {};
        if (Object.prototype.hasOwnProperty.call(payload, 'title')) {
            const title = normalizeVideoAdTitle(payload.title);
            if (!title) {
                const error = new Error('Tiêu đề video ads không được để trống.');
                error.status = 400;
                throw error;
            }
            const duplicated = await checkDuplicateVideoAdTitleOnProduction(
                ProductionVideoAdModel,
                title,
                productionTargetId
            );
            if (duplicated) {
                const error = new Error('Tiêu đề video ads đã tồn tại trên production.');
                error.status = 409;
                throw error;
            }
            updateData.title = title;
        }

        if (Object.prototype.hasOwnProperty.call(payload, 'description')) {
            updateData.description = sanitizeId(payload.description);
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'videoUrl')) {
            const videoUrl = sanitizeId(payload.videoUrl).trim();
            if (!videoUrl) {
                const error = new Error('Video ads cần có video hợp lệ.');
                error.status = 400;
                throw error;
            }
            updateData.videoUrl = videoUrl;
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'linkUrl')) {
            const linkUrl = sanitizeId(payload.linkUrl).trim();
            if (!linkUrl) {
                const error = new Error('Đường dẫn đích của video ads là bắt buộc.');
                error.status = 400;
                throw error;
            }
            updateData.linkUrl = linkUrl;
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'isActive')) {
            updateData.isActive = normalizeBoolean(payload.isActive, Boolean(beforeDoc.isActive));
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'status') && !Object.prototype.hasOwnProperty.call(payload, 'isActive')) {
            updateData.isActive = sanitizeId(payload.status).toLowerCase() === 'active';
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'priority')) {
            const parsedPriority = Number.parseInt(payload.priority, 10);
            if (!Number.isInteger(parsedPriority) || parsedPriority < 1) {
                const error = new Error('Độ ưu tiên của video ads phải là số nguyên lớn hơn hoặc bằng 1.');
                error.status = 400;
                throw error;
            }
            updateData.priority = parsedPriority;
        }

        const hasStartDate = Object.prototype.hasOwnProperty.call(payload, 'startDate');
        const hasEndDate = Object.prototype.hasOwnProperty.call(payload, 'endDate');
        if (hasStartDate) {
            updateData.startDate = normalizeAnnouncementDate(payload.startDate, beforeDoc.startDate || new Date());
        }
        if (hasEndDate) {
            updateData.endDate = normalizeAnnouncementDate(payload.endDate, null);
        }

        const nextStartDate = hasStartDate ? updateData.startDate : beforeDoc.startDate;
        const nextEndDate = hasEndDate ? updateData.endDate : beforeDoc.endDate;
        ensureDateRangeValid(nextStartDate, nextEndDate, 'video ads');

        // Khi thay đổi mốc lịch, cần reset cờ auto để cron xử lý đúng chu kỳ tiếp theo.
        if (hasStartDate && isDifferentDate(beforeDoc.startDate, updateData.startDate)) {
            updateData.autoStartExecutedAt = null;
        }
        if (hasEndDate && isDifferentDate(beforeDoc.endDate, updateData.endDate)) {
            updateData.autoEndExecutedAt = null;
        }

        const updatedDoc = await ProductionVideoAdModel.findByIdAndUpdate(
            toObjectIdIfValid(productionTargetId),
            updateData,
            { new: true }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy video ads trên production để cập nhật.');
            error.status = 404;
            throw error;
        }

        return { id: sanitizeId(updatedDoc._id) };
    }

    if (changeRequest.operation === CHANGE_OPERATION.DELETE) {
        const deletedDoc = await ProductionVideoAdModel.findByIdAndDelete(toObjectIdIfValid(productionTargetId));
        if (!deletedDoc) {
            const error = new Error('Không tìm thấy video ads trên production để xóa.');
            error.status = 404;
            throw error;
        }
        return { id: sanitizeId(deletedDoc._id) };
    }

    const error = new Error('Loại thao tác video ads không được hỗ trợ.');
    error.status = 400;
    throw error;
};

const applyChangeByModule = async (changeRequest) => {
    if (changeRequest.module === CHANGE_MODULE.QUESTION) {
        return applyQuestionChange(changeRequest);
    }
    if (changeRequest.module === CHANGE_MODULE.ESSAY) {
        return applyEssayChange(changeRequest);
    }
    if (changeRequest.module === CHANGE_MODULE.EXAM) {
        return applyExamChange(changeRequest);
    }
    if (changeRequest.module === CHANGE_MODULE.DICTIONARY) {
        return applyDictionaryChange(changeRequest);
    }
    if (changeRequest.module === CHANGE_MODULE.TOPIC) {
        return applyTopicChange(changeRequest);
    }
    if (changeRequest.module === CHANGE_MODULE.LESSON) {
        return applyLessonChange(changeRequest);
    }
    if (changeRequest.module === CHANGE_MODULE.ANNOUNCEMENT) {
        return applyAnnouncementChange(changeRequest);
    }
    if (changeRequest.module === CHANGE_MODULE.BANNER) {
        return applyBannerChange(changeRequest);
    }
    if (changeRequest.module === CHANGE_MODULE.VIDEO_AD) {
        return applyVideoAdChange(changeRequest);
    }
    const error = new Error('Module thay đổi không được hỗ trợ.');
    error.status = 400;
    throw error;
};

const extractEntityIdFromApplyResult = (applyResult) => {
    if (!applyResult || typeof applyResult !== 'object') return '';
    return sanitizeId(applyResult.id || applyResult._id);
};

const syncTargetMapAfterApply = async (requestDoc, applyResult) => {
    const module = requestDoc.module;
    const operation = requestDoc.operation;
    const requestId = sanitizeId(requestDoc.requestId);
    const productionTargetId = sanitizeId(requestDoc.targetId);
    const testTargetId = getRequestTestTargetId(requestDoc);

    if (!Object.values(CHANGE_MODULE).includes(module)) return;

    if (operation === CHANGE_OPERATION.CREATE) {
        const createdProductionId = extractEntityIdFromApplyResult(applyResult);
        if (!createdProductionId || !testTargetId) return;

        await upsertChangeTargetMap({
            module,
            productionTargetId: createdProductionId,
            testTargetId,
            sourceRequestId: requestId,
        });
        return;
    }

    if (operation === CHANGE_OPERATION.UPDATE) {
        if (!productionTargetId || !testTargetId) return;

        await upsertChangeTargetMap({
            module,
            productionTargetId,
            testTargetId,
            sourceRequestId: requestId,
        });
        return;
    }

    if (operation === CHANGE_OPERATION.DELETE) {
        if (!productionTargetId) return;
        await removeChangeTargetMap(module, productionTargetId);
    }
};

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
const parseSnapshotDate = (value) => {
    if (!value) return null;
    const parsed = value instanceof Date ? value : new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
};

// Gắn lại updatedAt cũ từ snapshot (nếu có) để tránh gây nhầm lẫn timeline chỉnh sửa.
const attachRollbackUpdatedAtFromSnapshot = (snapshot = {}, updateData = {}) => {
    const snapshotUpdatedAt = parseSnapshotDate(snapshot?.updatedAt);
    if (!snapshotUpdatedAt) return updateData;
    return {
        ...updateData,
        updatedAt: snapshotUpdatedAt,
    };
};

const buildRollbackQuestionUpdateData = (snapshot = {}, fallbackCategory = '') => {
    if (!Array.isArray(snapshot?.annotations)) {
        const error = new Error('Không thể rollback question vì snapshot thiếu danh sách chú thích.');
        error.status = 409;
        throw error;
    }

    const content = decodeTextWithAnnotationMarkup(snapshot?.content || '').text;
    const explanation = decodeTextWithAnnotationMarkup(snapshot?.explanation || '').text;
    const options = Array.isArray(snapshot?.options)
        ? snapshot.options.map((option, index) => ({
            key: sanitizeId(option?.key || String.fromCharCode(65 + index)).toUpperCase(),
            text: decodeTextWithAnnotationMarkup(option?.text || '').text,
            isCorrect: Boolean(option?.isCorrect),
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
        content,
        explanation,
        options,
        annotations,
        isLawUpdating: Boolean(snapshot?.isLawUpdating),
        isPriority: Boolean(snapshot?.isPriority),
        youtubeUrl: sanitizeId(snapshot?.youtubeUrl),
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

const buildRollbackEssayUpdateData = (snapshot = {}, fallbackCategory = '') => {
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

const buildRollbackDictionaryUpdateData = (snapshot = {}) => {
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

const buildRollbackTopicUpdateData = (snapshot = {}, fallbackCategory = '') => {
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

const buildRollbackLessonUpdateData = (snapshot = {}, fallbackCategory = '') => {
    const lessonName = normalizeLessonName(snapshot?.lessonName);
    const topicId = sanitizeId(snapshot?.topicId);
    const category = sanitizeId(snapshot?.category || fallbackCategory);
    const order = parseLessonOrder(snapshot?.order);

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

const buildRollbackAnnouncementUpdateData = (snapshot = {}) => {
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

    return attachRollbackUpdatedAtFromSnapshot(snapshot, {
        title,
        targetUrl,
        type: sanitizeText(snapshot?.type) || 'info',
        isActive: normalizeBoolean(snapshot?.isActive, false),
        priority: Number.isInteger(snapshot?.priority) ? snapshot.priority : 1,
        startDate: normalizeAnnouncementDate(snapshot?.startDate, new Date()),
        endDate: normalizeAnnouncementDate(snapshot?.endDate, null),
        autoStartExecutedAt: normalizeAnnouncementDate(snapshot?.autoStartExecutedAt, null),
        autoEndExecutedAt: normalizeAnnouncementDate(snapshot?.autoEndExecutedAt, null),
    });
};

const buildRollbackBannerUpdateData = (snapshot = {}) => {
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

    const rawPriority = Number.parseInt(snapshot?.priority, 10);
    const priority = Number.isInteger(rawPriority) && rawPriority > 0 ? rawPriority : 1;

    return attachRollbackUpdatedAtFromSnapshot(snapshot, {
        title,
        description: sanitizeId(snapshot?.description),
        imageUrl,
        linkUrl,
        isActive: normalizeBoolean(snapshot?.isActive, false),
        priority,
        startDate,
        endDate,
        autoStartExecutedAt: normalizeAnnouncementDate(snapshot?.autoStartExecutedAt, null),
        autoEndExecutedAt: normalizeAnnouncementDate(snapshot?.autoEndExecutedAt, null),
    });
};

const buildRollbackVideoAdUpdateData = (snapshot = {}) => {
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

    const rawPriority = Number.parseInt(snapshot?.priority, 10);
    const priority = Number.isInteger(rawPriority) && rawPriority > 0 ? rawPriority : 1;

    return attachRollbackUpdatedAtFromSnapshot(snapshot, {
        title,
        description: sanitizeId(snapshot?.description),
        videoUrl,
        linkUrl,
        isActive: normalizeBoolean(snapshot?.isActive, false),
        priority,
        startDate,
        endDate,
        autoStartExecutedAt: normalizeAnnouncementDate(snapshot?.autoStartExecutedAt, null),
        autoEndExecutedAt: normalizeAnnouncementDate(snapshot?.autoEndExecutedAt, null),
    });
};

const buildRollbackExamUpdateData = (snapshot = {}, fallbackCategory = '') => {
    const category = sanitizeId(snapshot?.category || fallbackCategory);
    const examName = normalizeExamName(snapshot?.name);
    const examType = normalizeExamType(snapshot?.type, 'multiple-choice');
    const examTime = normalizeExamTime(snapshot?.time, 7200);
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
        questions: questions.map((item) => ({
            order: item.order,
            questionId: item.questionId,
        })),
    });
};

const ensureRollbackSnapshot = (requestDoc) => {
    const beforeSnapshot = requestDoc?.preview?.before;
    if (beforeSnapshot && typeof beforeSnapshot === 'object') return beforeSnapshot;
    const error = new Error('Thiếu dữ liệu snapshot trước thay đổi để rollback.');
    error.status = 409;
    throw error;
};

const rollbackQuestionOnTest = async (requestDoc) => {
    const QuestionModel = getStagingQuestionModel();
    const testTargetId = getRequestTestTargetId(requestDoc);
    const testTargetObjectId = toObjectIdIfValid(testTargetId);
    if (!testTargetObjectId) {
        const error = new Error('Không xác định được testTargetId của request question.');
        error.status = 400;
        throw error;
    }

    if (requestDoc.operation === CHANGE_OPERATION.CREATE) {
        const deletedDoc = await QuestionModel.findByIdAndDelete(testTargetObjectId);
        return {
            module: CHANGE_MODULE.QUESTION,
            operation: CHANGE_OPERATION.CREATE,
            testTargetId,
            removed: Boolean(deletedDoc),
        };
    }

    const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
    const rollbackData = buildRollbackQuestionUpdateData(
        beforeSnapshot,
        requestDoc?.category || requestDoc?.payload?.category
    );

    if (requestDoc.operation === CHANGE_OPERATION.UPDATE) {
        const updatedDoc = await QuestionModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { new: true, timestamps: false }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy question trên server test để rollback cập nhật.');
            error.status = 404;
            throw error;
        }
        return {
            module: CHANGE_MODULE.QUESTION,
            operation: CHANGE_OPERATION.UPDATE,
            testTargetId,
            restored: true,
        };
    }

    if (requestDoc.operation === CHANGE_OPERATION.DELETE) {
        const restoredDoc = await QuestionModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { new: true, upsert: true, setDefaultsOnInsert: true, timestamps: false }
        );
        return {
            module: CHANGE_MODULE.QUESTION,
            operation: CHANGE_OPERATION.DELETE,
            testTargetId: sanitizeId(restoredDoc?._id) || testTargetId,
            restored: true,
        };
    }

    const error = new Error('Loại thao tác question không hợp lệ để rollback.');
    error.status = 400;
    throw error;
};

const rollbackEssayOnTest = async (requestDoc) => {
    const EssayModel = getStagingEssayModel();
    const testTargetId = getRequestTestTargetId(requestDoc);
    const testTargetObjectId = toObjectIdIfValid(testTargetId);
    if (!testTargetObjectId) {
        const error = new Error('Không xác định được testTargetId của request tự luận.');
        error.status = 400;
        throw error;
    }

    if (requestDoc.operation === CHANGE_OPERATION.CREATE) {
        const deletedDoc = await EssayModel.findByIdAndDelete(testTargetObjectId);
        return {
            module: CHANGE_MODULE.ESSAY,
            operation: CHANGE_OPERATION.CREATE,
            testTargetId,
            removed: Boolean(deletedDoc),
        };
    }

    const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
    const rollbackData = buildRollbackEssayUpdateData(
        beforeSnapshot,
        requestDoc?.category || requestDoc?.payload?.category
    );

    if (requestDoc.operation === CHANGE_OPERATION.UPDATE) {
        const updatedDoc = await EssayModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { new: true, timestamps: false }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy bài tự luận trên server test để rollback cập nhật.');
            error.status = 404;
            throw error;
        }
        return {
            module: CHANGE_MODULE.ESSAY,
            operation: CHANGE_OPERATION.UPDATE,
            testTargetId,
            restored: true,
        };
    }

    if (requestDoc.operation === CHANGE_OPERATION.DELETE) {
        const restoredDoc = await EssayModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { new: true, upsert: true, setDefaultsOnInsert: true, timestamps: false }
        );
        return {
            module: CHANGE_MODULE.ESSAY,
            operation: CHANGE_OPERATION.DELETE,
            testTargetId: sanitizeId(restoredDoc?._id) || testTargetId,
            restored: true,
        };
    }

    const error = new Error('Loại thao tác tự luận không hợp lệ để rollback.');
    error.status = 400;
    throw error;
};

const rollbackDictionaryOnTest = async (requestDoc) => {
    const DictionaryModel = getStagingDictionaryModel();
    const QuestionModel = getStagingQuestionModel();
    const EssayModel = getStagingEssayModel();
    const payload = sanitizePayloadObject(requestDoc?.payload);

    if (
        requestDoc.operation === CHANGE_OPERATION.UPDATE
        && isDictionaryBulkAutoAnnotatePayload(payload)
    ) {
        const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
        const rollbackItems = parseDictionaryBulkSnapshotItems(beforeSnapshot?.items);
        if (!rollbackItems.length) {
            const error = new Error('Không thể rollback hàng loạt vì thiếu dữ liệu trước thay đổi.');
            error.status = 409;
            throw error;
        }

        await DictionaryModel.bulkWrite(
            rollbackItems.map((item) => ({
                updateOne: {
                    filter: { _id: item.id },
                    update: {
                        $set: {
                            autoAnnotateEnabled: Boolean(item.autoAnnotateEnabled),
                            updatedAt: item.updatedAt || new Date(),
                        },
                    },
                },
            })),
            { ordered: false }
        );

        const autoAnnotationSync = await syncBulkDictionaryAutoAnnotationForQuestions({
            questionModel: QuestionModel,
            dictionaries: rollbackItems.map((item) => ({
                dictionaryId: item.id,
                term: item.term,
                enabled: Boolean(item.autoAnnotateEnabled),
            })),
        });

        return {
            module: CHANGE_MODULE.DICTIONARY,
            operation: CHANGE_OPERATION.UPDATE,
            action: DICTIONARY_BULK_AUTO_ANNOTATE_ACTION,
            restoredCount: rollbackItems.length,
            autoAnnotationSync,
        };
    }

    const testTargetId = getRequestTestTargetId(requestDoc);
    const testTargetObjectId = toObjectIdIfValid(testTargetId);
    if (!testTargetObjectId) {
        const error = new Error('Không xác định được testTargetId của request từ điển.');
        error.status = 400;
        throw error;
    }

    if (requestDoc.operation === CHANGE_OPERATION.CREATE) {
        const deletedDoc = await DictionaryModel.findByIdAndDelete(testTargetObjectId);
        const linkedAnnotationCleanup = await cleanupDictionaryReferencesByModels({
            questionModel: QuestionModel,
            essayModel: EssayModel,
            dictionaryId: testTargetId,
        });

        return {
            module: CHANGE_MODULE.DICTIONARY,
            operation: CHANGE_OPERATION.CREATE,
            testTargetId,
            removed: Boolean(deletedDoc),
            linkedAnnotationCleanup,
        };
    }

    const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
    const rollbackData = buildRollbackDictionaryUpdateData(beforeSnapshot);

    if (requestDoc.operation === CHANGE_OPERATION.UPDATE) {
        const updatedDoc = await DictionaryModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { new: true, timestamps: false }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy thuật ngữ trên server test để rollback cập nhật.');
            error.status = 404;
            throw error;
        }

        const autoAnnotationSync = await syncDictionaryAutoAnnotationForQuestions({
            questionModel: QuestionModel,
            dictionaryId: testTargetId,
            term: rollbackData.term,
            enabled: rollbackData.autoAnnotateEnabled,
        });

        return {
            module: CHANGE_MODULE.DICTIONARY,
            operation: CHANGE_OPERATION.UPDATE,
            testTargetId,
            restored: true,
            autoAnnotationSync,
        };
    }

    if (requestDoc.operation === CHANGE_OPERATION.DELETE) {
        const restoredDoc = await DictionaryModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { new: true, upsert: true, setDefaultsOnInsert: true, timestamps: false }
        );
        const autoAnnotationSync = await syncDictionaryAutoAnnotationForQuestions({
            questionModel: QuestionModel,
            dictionaryId: sanitizeId(restoredDoc?._id) || testTargetId,
            term: rollbackData.term,
            enabled: rollbackData.autoAnnotateEnabled,
        });

        return {
            module: CHANGE_MODULE.DICTIONARY,
            operation: CHANGE_OPERATION.DELETE,
            testTargetId: sanitizeId(restoredDoc?._id) || testTargetId,
            restored: true,
            autoAnnotationSync,
        };
    }

    const error = new Error('Loại thao tác từ điển không hợp lệ để rollback.');
    error.status = 400;
    throw error;
};

const rollbackTopicOnTest = async (requestDoc) => {
    const TopicModel = getStagingTopicModel();
    const LessonModel = getStagingLessonModel();
    const testTargetId = getRequestTestTargetId(requestDoc);
    const testTargetObjectId = toObjectIdIfValid(testTargetId);
    if (!testTargetObjectId) {
        const error = new Error('Không xác định được testTargetId của request chủ đề.');
        error.status = 400;
        throw error;
    }

    if (requestDoc.operation === CHANGE_OPERATION.CREATE) {
        // Khi rollback thao tác tạo chủ đề, cần xóa kèm toàn bộ bài học để không tạo dữ liệu mồ côi.
        const deletedLessonResult = await LessonModel.deleteMany({ topicId: testTargetObjectId });
        const deletedDoc = await TopicModel.findByIdAndDelete(testTargetObjectId);
        return {
            module: CHANGE_MODULE.TOPIC,
            operation: CHANGE_OPERATION.CREATE,
            testTargetId,
            removed: Boolean(deletedDoc),
            removedLessonCount: Number(deletedLessonResult?.deletedCount || 0),
        };
    }

    const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
    const rollbackData = buildRollbackTopicUpdateData(
        beforeSnapshot,
        requestDoc?.category || requestDoc?.payload?.category
    );

    if (requestDoc.operation === CHANGE_OPERATION.UPDATE) {
        const updatedDoc = await TopicModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { new: true, timestamps: false }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy chủ đề trên server test để rollback cập nhật.');
            error.status = 404;
            throw error;
        }
        return {
            module: CHANGE_MODULE.TOPIC,
            operation: CHANGE_OPERATION.UPDATE,
            testTargetId,
            restored: true,
        };
    }

    if (requestDoc.operation === CHANGE_OPERATION.DELETE) {
        const restoredDoc = await TopicModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { new: true, upsert: true, setDefaultsOnInsert: true, timestamps: false }
        );

        // Khôi phục lại các bài học đã bị xóa theo chủ đề khi request DELETE bị reject.
        const deletedLessonsSnapshot = Array.isArray(beforeSnapshot?.deletedLessons)
            ? beforeSnapshot.deletedLessons
            : [];
        let restoredLessonCount = 0;

        for (const lessonSnapshot of deletedLessonsSnapshot) {
            const lessonId = sanitizeId(lessonSnapshot?.id);
            const lessonObjectId = toObjectIdIfValid(lessonId);
            if (!lessonObjectId) continue;

            const lessonRollbackData = buildRollbackLessonUpdateData(
                {
                    ...lessonSnapshot,
                    topicId: sanitizeId(restoredDoc?._id) || testTargetId,
                    category: sanitizeId(lessonSnapshot?.category || rollbackData?.category),
                },
                rollbackData?.category
            );

            await LessonModel.findByIdAndUpdate(
                lessonObjectId,
                lessonRollbackData,
                { new: true, upsert: true, setDefaultsOnInsert: true, timestamps: false }
            );
            restoredLessonCount += 1;
        }

        return {
            module: CHANGE_MODULE.TOPIC,
            operation: CHANGE_OPERATION.DELETE,
            testTargetId: sanitizeId(restoredDoc?._id) || testTargetId,
            restored: true,
            restoredLessonCount,
        };
    }

    const error = new Error('Loại thao tác chủ đề không hợp lệ để rollback.');
    error.status = 400;
    throw error;
};

const rollbackLessonOnTest = async (requestDoc) => {
    const LessonModel = getStagingLessonModel();
    const testTargetId = getRequestTestTargetId(requestDoc);
    const testTargetObjectId = toObjectIdIfValid(testTargetId);
    if (!testTargetObjectId) {
        const error = new Error('Không xác định được testTargetId của request bài học.');
        error.status = 400;
        throw error;
    }

    if (requestDoc.operation === CHANGE_OPERATION.CREATE) {
        const deletedDoc = await LessonModel.findByIdAndDelete(testTargetObjectId);
        return {
            module: CHANGE_MODULE.LESSON,
            operation: CHANGE_OPERATION.CREATE,
            testTargetId,
            removed: Boolean(deletedDoc),
        };
    }

    const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
    const rollbackData = buildRollbackLessonUpdateData(
        beforeSnapshot,
        requestDoc?.category || requestDoc?.payload?.category
    );

    if (requestDoc.operation === CHANGE_OPERATION.UPDATE) {
        const updatedDoc = await LessonModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { new: true, timestamps: false }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy bài học trên server test để rollback cập nhật.');
            error.status = 404;
            throw error;
        }
        return {
            module: CHANGE_MODULE.LESSON,
            operation: CHANGE_OPERATION.UPDATE,
            testTargetId,
            restored: true,
        };
    }

    if (requestDoc.operation === CHANGE_OPERATION.DELETE) {
        const restoredDoc = await LessonModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { new: true, upsert: true, setDefaultsOnInsert: true, timestamps: false }
        );
        return {
            module: CHANGE_MODULE.LESSON,
            operation: CHANGE_OPERATION.DELETE,
            testTargetId: sanitizeId(restoredDoc?._id) || testTargetId,
            restored: true,
        };
    }

    const error = new Error('Loại thao tác bài học không hợp lệ để rollback.');
    error.status = 400;
    throw error;
};

const rollbackAnnouncementOnTest = async (requestDoc) => {
    const AnnouncementModel = getStagingAnnouncementModel();
    const payload = sanitizePayloadObject(requestDoc?.payload);
    const reorderUpdates = normalizeAnnouncementPriorityUpdates(payload?.priorityUpdates);
    const testTargetId = getRequestTestTargetId(requestDoc);
    const testTargetObjectId = toObjectIdIfValid(testTargetId);

    if (requestDoc.operation === CHANGE_OPERATION.UPDATE && reorderUpdates.length > 0) {
        const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
        const reorderItems = Array.isArray(beforeSnapshot?.reorderItems)
            ? beforeSnapshot.reorderItems
            : [];
        if (reorderItems.length === 0) {
            const error = new Error('Thiếu snapshot thứ tự ưu tiên để rollback thông báo trên server test.');
            error.status = 409;
            throw error;
        }

        const bulkOps = reorderItems
            .map((item) => {
                const objectId = toObjectIdIfValid(item?.id);
                if (!objectId) return null;
                const parsedPriority = Number.parseInt(item?.priority, 10);
                if (!Number.isInteger(parsedPriority) || parsedPriority < 1) return null;

                const snapshotUpdatedAt = parseSnapshotDate(item?.updatedAt);
                const setData = { priority: parsedPriority };
                if (snapshotUpdatedAt) {
                    setData.updatedAt = snapshotUpdatedAt;
                }

                return {
                    updateOne: {
                        filter: { _id: objectId },
                        update: { $set: setData },
                    },
                };
            })
            .filter(Boolean);

        if (bulkOps.length === 0) {
            const error = new Error('Không có bản ghi hợp lệ để rollback thứ tự thông báo.');
            error.status = 409;
            throw error;
        }

        await AnnouncementModel.bulkWrite(bulkOps, { ordered: false });
        return {
            module: CHANGE_MODULE.ANNOUNCEMENT,
            operation: CHANGE_OPERATION.UPDATE,
            testTargetId: '',
            restored: true,
            restoredCount: bulkOps.length,
        };
    }

    if (!testTargetObjectId) {
        const error = new Error('Không xác định được testTargetId của request announcement.');
        error.status = 400;
        throw error;
    }

    if (requestDoc.operation === CHANGE_OPERATION.CREATE) {
        const deletedDoc = await AnnouncementModel.findByIdAndDelete(testTargetObjectId);
        return {
            module: CHANGE_MODULE.ANNOUNCEMENT,
            operation: CHANGE_OPERATION.CREATE,
            testTargetId,
            removed: Boolean(deletedDoc),
        };
    }

    const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
    const rollbackData = buildRollbackAnnouncementUpdateData(beforeSnapshot);

    if (requestDoc.operation === CHANGE_OPERATION.UPDATE) {
        const updatedDoc = await AnnouncementModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { new: true, timestamps: false }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy announcement trên server test để rollback cập nhật.');
            error.status = 404;
            throw error;
        }
        return {
            module: CHANGE_MODULE.ANNOUNCEMENT,
            operation: CHANGE_OPERATION.UPDATE,
            testTargetId,
            restored: true,
        };
    }

    if (requestDoc.operation === CHANGE_OPERATION.DELETE) {
        const restoredDoc = await AnnouncementModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { new: true, upsert: true, setDefaultsOnInsert: true, timestamps: false }
        );
        return {
            module: CHANGE_MODULE.ANNOUNCEMENT,
            operation: CHANGE_OPERATION.DELETE,
            testTargetId: sanitizeId(restoredDoc?._id) || testTargetId,
            restored: true,
        };
    }

    const error = new Error('Loại thao tác announcement không hợp lệ để rollback.');
    error.status = 400;
    throw error;
};

const rollbackBannerOnTest = async (requestDoc) => {
    const BannerModel = getStagingBannerModel();
    const testTargetId = getRequestTestTargetId(requestDoc);
    const testTargetObjectId = toObjectIdIfValid(testTargetId);
    if (!testTargetObjectId) {
        const error = new Error('Không xác định được testTargetId của request banner.');
        error.status = 400;
        throw error;
    }

    if (requestDoc.operation === CHANGE_OPERATION.CREATE) {
        const deletedDoc = await BannerModel.findByIdAndDelete(testTargetObjectId);
        return {
            module: CHANGE_MODULE.BANNER,
            operation: CHANGE_OPERATION.CREATE,
            testTargetId,
            removed: Boolean(deletedDoc),
        };
    }

    const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
    const rollbackData = buildRollbackBannerUpdateData(beforeSnapshot);

    if (requestDoc.operation === CHANGE_OPERATION.UPDATE) {
        const updatedDoc = await BannerModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { new: true, timestamps: false }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy banner trên server test để rollback cập nhật.');
            error.status = 404;
            throw error;
        }

        return {
            module: CHANGE_MODULE.BANNER,
            operation: CHANGE_OPERATION.UPDATE,
            testTargetId,
            restored: true,
        };
    }

    if (requestDoc.operation === CHANGE_OPERATION.DELETE) {
        const restoredDoc = await BannerModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { new: true, upsert: true, setDefaultsOnInsert: true, timestamps: false }
        );
        return {
            module: CHANGE_MODULE.BANNER,
            operation: CHANGE_OPERATION.DELETE,
            testTargetId: sanitizeId(restoredDoc?._id) || testTargetId,
            restored: true,
        };
    }

    const error = new Error('Loại thao tác banner không hợp lệ để rollback.');
    error.status = 400;
    throw error;
};

const rollbackVideoAdOnTest = async (requestDoc) => {
    const VideoAdModel = getStagingVideoAdModel();
    const testTargetId = getRequestTestTargetId(requestDoc);
    const testTargetObjectId = toObjectIdIfValid(testTargetId);
    if (!testTargetObjectId) {
        const error = new Error('Không xác định được testTargetId của request video ads.');
        error.status = 400;
        throw error;
    }

    if (requestDoc.operation === CHANGE_OPERATION.CREATE) {
        const deletedDoc = await VideoAdModel.findByIdAndDelete(testTargetObjectId);
        return {
            module: CHANGE_MODULE.VIDEO_AD,
            operation: CHANGE_OPERATION.CREATE,
            testTargetId,
            removed: Boolean(deletedDoc),
        };
    }

    const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
    const rollbackData = buildRollbackVideoAdUpdateData(beforeSnapshot);

    if (requestDoc.operation === CHANGE_OPERATION.UPDATE) {
        const updatedDoc = await VideoAdModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { new: true, timestamps: false }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy video ads trên server test để rollback cập nhật.');
            error.status = 404;
            throw error;
        }

        return {
            module: CHANGE_MODULE.VIDEO_AD,
            operation: CHANGE_OPERATION.UPDATE,
            testTargetId,
            restored: true,
        };
    }

    if (requestDoc.operation === CHANGE_OPERATION.DELETE) {
        const restoredDoc = await VideoAdModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { new: true, upsert: true, setDefaultsOnInsert: true, timestamps: false }
        );
        return {
            module: CHANGE_MODULE.VIDEO_AD,
            operation: CHANGE_OPERATION.DELETE,
            testTargetId: sanitizeId(restoredDoc?._id) || testTargetId,
            restored: true,
        };
    }

    const error = new Error('Loại thao tác video ads không hợp lệ để rollback.');
    error.status = 400;
    throw error;
};

const rollbackExamOnTest = async (requestDoc) => {
    const ExamModel = getStagingExamModel();
    const testTargetId = getRequestTestTargetId(requestDoc);
    const testTargetObjectId = toObjectIdIfValid(testTargetId);
    if (!testTargetObjectId) {
        const error = new Error('Không xác định được testTargetId của request bộ đề.');
        error.status = 400;
        throw error;
    }

    if (requestDoc.operation === CHANGE_OPERATION.CREATE) {
        const deletedDoc = await ExamModel.findByIdAndDelete(testTargetObjectId);
        return {
            module: CHANGE_MODULE.EXAM,
            operation: CHANGE_OPERATION.CREATE,
            testTargetId,
            removed: Boolean(deletedDoc),
        };
    }

    const beforeSnapshot = ensureRollbackSnapshot(requestDoc);
    const rollbackData = buildRollbackExamUpdateData(
        beforeSnapshot,
        requestDoc?.category || requestDoc?.payload?.category
    );

    if (requestDoc.operation === CHANGE_OPERATION.UPDATE) {
        const updatedDoc = await ExamModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { new: true, timestamps: false }
        );
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy bộ đề trên server test để rollback cập nhật.');
            error.status = 404;
            throw error;
        }
        return {
            module: CHANGE_MODULE.EXAM,
            operation: CHANGE_OPERATION.UPDATE,
            testTargetId,
            restored: true,
        };
    }

    if (requestDoc.operation === CHANGE_OPERATION.DELETE) {
        const restoredDoc = await ExamModel.findByIdAndUpdate(
            testTargetObjectId,
            rollbackData,
            { new: true, upsert: true, setDefaultsOnInsert: true, timestamps: false }
        );
        return {
            module: CHANGE_MODULE.EXAM,
            operation: CHANGE_OPERATION.DELETE,
            testTargetId: sanitizeId(restoredDoc?._id) || testTargetId,
            restored: true,
        };
    }

    const error = new Error('Loại thao tác exam không hợp lệ để rollback.');
    error.status = 400;
    throw error;
};

const rollbackRejectedRequestOnTest = async (requestDoc) => {
    const attemptedAt = new Date();
    try {
        let rollbackResult = null;
        if (requestDoc?.module === CHANGE_MODULE.QUESTION) {
            rollbackResult = await rollbackQuestionOnTest(requestDoc);
        } else if (requestDoc?.module === CHANGE_MODULE.ESSAY) {
            rollbackResult = await rollbackEssayOnTest(requestDoc);
        } else if (requestDoc?.module === CHANGE_MODULE.EXAM) {
            rollbackResult = await rollbackExamOnTest(requestDoc);
        } else if (requestDoc?.module === CHANGE_MODULE.DICTIONARY) {
            rollbackResult = await rollbackDictionaryOnTest(requestDoc);
        } else if (requestDoc?.module === CHANGE_MODULE.TOPIC) {
            rollbackResult = await rollbackTopicOnTest(requestDoc);
        } else if (requestDoc?.module === CHANGE_MODULE.LESSON) {
            rollbackResult = await rollbackLessonOnTest(requestDoc);
        } else if (requestDoc?.module === CHANGE_MODULE.ANNOUNCEMENT) {
            rollbackResult = await rollbackAnnouncementOnTest(requestDoc);
        } else if (requestDoc?.module === CHANGE_MODULE.BANNER) {
            rollbackResult = await rollbackBannerOnTest(requestDoc);
        } else if (requestDoc?.module === CHANGE_MODULE.VIDEO_AD) {
            rollbackResult = await rollbackVideoAdOnTest(requestDoc);
        } else {
            const error = new Error('Module không hợp lệ để rollback.');
            error.status = 400;
            throw error;
        }

        return {
            attemptedAt,
            rolledBackAt: new Date(),
            status: 'SUCCESS',
            rollbackResult,
            lastError: '',
        };
    } catch (error) {
        return {
            attemptedAt,
            rolledBackAt: null,
            status: 'FAILED',
            rollbackResult: null,
            lastError: error?.message || 'Rollback dữ liệu test thất bại.',
        };
    }
};

export const shouldQueueOperation = (moduleName) => {
    return isModuleApprovalEnabled(moduleName);
};

export const createChangeRequest = async ({
    module,
    operation,
    category = '',
    topicId = '',
    targetId = '',
    batchId = '',
    batchType = '',
    batchOrder = 0,
    batchStt = '',
    payload = null,
    requester,
    stageOptions = null,
}) => {
    if (!Object.values(CHANGE_MODULE).includes(module)) {
        const error = new Error('Module thay đổi không hợp lệ.');
        error.status = 400;
        throw error;
    }

    if (!Object.values(CHANGE_OPERATION).includes(operation)) {
        const error = new Error('Loại thao tác không hợp lệ.');
        error.status = 400;
        throw error;
    }

    const normalizedBatchId = sanitizeId(batchId);
    let normalizedBatchType = sanitizeId(batchType);
    const parsedBatchOrder = Number.parseInt(batchOrder, 10);
    const normalizedBatchStt = sanitizeId(batchStt);
    const normalizedBatchOrder = Number.isInteger(parsedBatchOrder) && parsedBatchOrder >= 0
        ? parsedBatchOrder
        : 0;
    const inferBatchTypeByModule = (moduleName) => {
        if (moduleName === CHANGE_MODULE.QUESTION) return CHANGE_BATCH_TYPE.IMPORT_QUESTION || '';
        if (moduleName === CHANGE_MODULE.DICTIONARY) return CHANGE_BATCH_TYPE.IMPORT_DICTIONARY || '';
        return '';
    };
    const validBatchTypes = Object.values(CHANGE_BATCH_TYPE);

    // Suy luận batchType theo module để tương thích ngược khi client chưa gửi.
    if (normalizedBatchId && !normalizedBatchType) {
        normalizedBatchType = inferBatchTypeByModule(module);
    }

    if (normalizedBatchType && !validBatchTypes.includes(normalizedBatchType)) {
        normalizedBatchType = inferBatchTypeByModule(module);
    }

    // Nếu sau khi suy luận vẫn không có batchType hợp lệ thì giữ batchType rỗng.
    // Mục tiêu là không làm fail toàn bộ lô import chỉ vì metadata batch.
    if (normalizedBatchType && !validBatchTypes.includes(normalizedBatchType)) {
        normalizedBatchType = '';
    }

    if (!normalizedBatchId && normalizedBatchType) {
        const error = new Error('Thiếu thông tin lô duyệt import.');
        error.status = 400;
        throw error;
    }

    const sanitizedRequester = sanitizeRequester(requester);

    // Luôn thao tác trước trên server test, sau đó mới tạo request chờ duyệt.
    const normalizedPayload = payload && typeof payload === 'object' ? payload : null;
    const normalizedTopicId = sanitizeId(topicId);
    const payloadForStage = (
        module === CHANGE_MODULE.LESSON
        && normalizedPayload
        && !sanitizeId(normalizedPayload.topicId)
        && normalizedTopicId
    )
        ? { ...normalizedPayload, topicId: normalizedTopicId }
        : normalizedPayload;

    const stageResult = await stageChangeOnTestBeforeApproval({
        module,
        operation,
        category,
        topicId: normalizedTopicId,
        targetId,
        payload: payloadForStage,
        requester: sanitizedRequester,
        stageOptions,
    });
    const resolvedOperation = sanitizeId(stageResult?.resolvedOperation) || operation;
    const resolvedTargetId = sanitizeId(
        resolvedOperation === CHANGE_OPERATION.UPDATE
            ? (targetId || stageResult?.testTargetId || '')
            : targetId
    );
    const normalizedPreview = normalizePreview(stageResult?.preview || {});
    const targetLabel = buildTargetLabel({
        module,
        operation: resolvedOperation,
        category: sanitizeId(category),
        targetId: resolvedTargetId,
        testTargetId: sanitizeId(stageResult?.testTargetId),
        payload: payloadForStage,
        preview: normalizedPreview,
    });
    const summary = buildRequestSummary({
        module,
        operation: resolvedOperation,
        targetLabel,
    });

    const ChangeRequest = getChangeRequestModel();
    const requestDoc = await ChangeRequest.create({
        requestId: randomUUID(),
        idempotencyKey: randomUUID(),
        module,
        operation: resolvedOperation,
        category: sanitizeId(category),
        targetId: resolvedTargetId,
        batchId: normalizedBatchId,
        batchType: normalizedBatchId ? normalizedBatchType : '',
        batchOrder: normalizedBatchId ? normalizedBatchOrder : 0,
        // Chỉ lưu STT khi request thuộc lô import để giữ dữ liệu rõ nghĩa.
        batchStt: normalizedBatchId ? normalizedBatchStt : '',
        targetLabel,
        summary,
        payload: payloadForStage,
        preview: normalizedPreview,
        requestedBy: sanitizedRequester,
        staging: {
            testTargetId: sanitizeId(stageResult?.testTargetId),
            stagedAt: stageResult?.staged ? new Date() : null,
        },
        status: CHANGE_STATUS.PENDING,
    });

    return {
        ...mapChangeRequest(requestDoc),
        stagingData: stageResult?.stagedData || null,
    };
};

export const listChangeRequests = async (query = {}) => {
    const ChangeRequest = getChangeRequestModel();
    const parsedQuery = parseListQuery(query);
    const filter = buildListFilter(parsedQuery);
    const skip = (parsedQuery.page - 1) * parsedQuery.limit;

    const [items, total] = await Promise.all([
        ChangeRequest.find(filter).sort({ createdAt: -1 }).skip(skip).limit(parsedQuery.limit),
        ChangeRequest.countDocuments(filter),
    ]);
    const mappedItems = await Promise.all(items.map((item) => enrichChangeRequestSummary(item)));

    return {
        items: mappedItems,
        page: parsedQuery.page,
        limit: parsedQuery.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / parsedQuery.limit)),
    };
};

export const getChangeRequestByRequestId = async (requestId) => {
    const normalizedRequestId = sanitizeId(requestId);
    if (!normalizedRequestId) {
        const error = new Error('Thiếu mã yêu cầu.');
        error.status = 400;
        throw error;
    }

    const ChangeRequest = getChangeRequestModel();
    const requestDoc = await ChangeRequest.findOne({ requestId: normalizedRequestId });
    if (!requestDoc) {
        const error = new Error('Không tìm thấy yêu cầu duyệt.');
        error.status = 404;
        throw error;
    }

    return requestDoc;
};

export const getChangeRequestDetailByRequestId = async (requestId) => {
    const requestDoc = await getChangeRequestByRequestId(requestId);
    return enrichChangeRequestDetail(requestDoc);
};

const saveApplyFailed = async (requestDoc, error, reviewer) => {
    requestDoc.status = CHANGE_STATUS.FAILED;
    requestDoc.apply = {
        ...requestDoc.apply,
        appliedAt: new Date(),
        appliedBy: reviewer,
        applyResult: null,
        lastError: error?.message || 'Không thể áp dụng thay đổi.',
    };
    await requestDoc.save();
    return mapChangeRequest(requestDoc);
};

const applyApprovedRequest = async (requestDoc, reviewer) => {
    try {
        await ensureNoBlockingPreviousRequests(requestDoc);
        const applyResult = await applyChangeByModule(requestDoc);
        requestDoc.status = CHANGE_STATUS.APPLIED;
        requestDoc.apply = {
            ...requestDoc.apply,
            appliedAt: new Date(),
            appliedBy: reviewer,
            applyResult: applyResult || null,
            lastError: '',
        };
        await requestDoc.save();

        // Đồng bộ mapping ID sau khi apply thành công (không làm fail luồng chính).
        try {
            await syncTargetMapAfterApply(requestDoc, applyResult);
        } catch (error) {
            console.warn(`Cảnh báo đồng bộ mapping thất bại cho request ${requestDoc.requestId}: ${error.message}`);
        }

        return mapChangeRequest(requestDoc);
    } catch (error) {
        return saveApplyFailed(requestDoc, error, reviewer);
    }
};

const getConflictErrorForReviewAction = async (requestId, expectedStatuses, fallbackMessage) => {
    const existingRequest = await getChangeRequestByRequestId(requestId);
    const error = new Error(
        expectedStatuses.includes(existingRequest.status)
            ? fallbackMessage
            : 'Yêu cầu này không ở trạng thái cho phép thao tác.'
    );
    error.status = 409;
    throw error;
};

export const approveChangeRequest = async (requestId, reviewer, reviewNote = '') => {
    const sanitizedReviewer = sanitizeRequester(reviewer);
    const normalizedRequestId = sanitizeId(requestId);
    const ChangeRequest = getChangeRequestModel();
    const reviewedAt = new Date();

    const pendingRequest = await ChangeRequest.findOne({
        requestId: normalizedRequestId,
        status: CHANGE_STATUS.PENDING,
    });
    if (!pendingRequest) {
        return getConflictErrorForReviewAction(
            requestId,
            [CHANGE_STATUS.PENDING],
            'Không thể duyệt yêu cầu do có xung đột cập nhật.'
        );
    }

    await ensureNoBlockingPreviousRequests(pendingRequest);

    const requestDoc = await ChangeRequest.findOneAndUpdate(
        {
            requestId: normalizedRequestId,
            status: CHANGE_STATUS.PENDING,
        },
        {
            $set: {
                status: CHANGE_STATUS.APPROVED,
                'review.reviewedBy': sanitizedReviewer,
                'review.reviewedAt': reviewedAt,
                'review.reviewNote': sanitizeId(reviewNote),
            },
        },
        { new: true }
    );

    if (!requestDoc) {
        return getConflictErrorForReviewAction(
            requestId,
            [CHANGE_STATUS.PENDING],
            'Không thể duyệt yêu cầu do có xung đột cập nhật.'
        );
    }

    return applyApprovedRequest(requestDoc, sanitizedReviewer);
};

export const rejectChangeRequest = async (requestId, reviewer, reviewNote = '') => {
    const sanitizedReviewer = sanitizeRequester(reviewer);
    const normalizedRequestId = sanitizeId(requestId);
    const ChangeRequest = getChangeRequestModel();

    const requestDoc = await ChangeRequest.findOneAndUpdate(
        {
            requestId: normalizedRequestId,
            status: { $in: [CHANGE_STATUS.PENDING, CHANGE_STATUS.FAILED] },
        },
        {
            $set: {
                status: CHANGE_STATUS.REJECTED,
                'review.reviewedBy': sanitizedReviewer,
                'review.reviewedAt': new Date(),
                'review.reviewNote': sanitizeId(reviewNote),
            },
        },
        { new: true }
    );

    if (!requestDoc) {
        const existingRequest = await getChangeRequestByRequestId(requestId);
        const error = new Error(
            existingRequest.status === CHANGE_STATUS.PENDING || existingRequest.status === CHANGE_STATUS.FAILED
                ? 'Không thể từ chối yêu cầu do có xung đột cập nhật.'
                : 'Yêu cầu này không thể từ chối ở trạng thái hiện tại.'
        );
        error.status = 409;
        throw error;
    }

    const rollbackState = await rollbackRejectedRequestOnTest(requestDoc);
    requestDoc.rollback = {
        attemptedAt: rollbackState.attemptedAt,
        rolledBackAt: rollbackState.rolledBackAt,
        status: rollbackState.status,
        rollbackResult: rollbackState.rollbackResult,
        lastError: rollbackState.lastError,
    };
    await requestDoc.save();

    return mapChangeRequest(requestDoc);
};
export const retryChangeRequest = async (requestId, reviewer, reviewNote = '') => {
    const sanitizedReviewer = sanitizeRequester(reviewer);
    const normalizedRequestId = sanitizeId(requestId);
    const ChangeRequest = getChangeRequestModel();

    const failedRequest = await ChangeRequest.findOne({
        requestId: normalizedRequestId,
        status: CHANGE_STATUS.FAILED,
    });
    if (!failedRequest) {
        return getConflictErrorForReviewAction(
            requestId,
            [CHANGE_STATUS.FAILED],
            'Không thể thử lại yêu cầu do có xung đột cập nhật.'
        );
    }

    await ensureNoBlockingPreviousRequests(failedRequest);

    const requestDoc = await ChangeRequest.findOneAndUpdate(
        {
            requestId: normalizedRequestId,
            status: CHANGE_STATUS.FAILED,
        },
        {
            $set: {
                status: CHANGE_STATUS.APPROVED,
                'review.reviewedBy': sanitizedReviewer,
                'review.reviewedAt': new Date(),
                'review.reviewNote': sanitizeId(reviewNote),
            },
        },
        { new: true }
    );

    if (!requestDoc) {
        return getConflictErrorForReviewAction(
            requestId,
            [CHANGE_STATUS.FAILED],
            'Không thể thử lại yêu cầu do có xung đột cập nhật.'
        );
    }

    return applyApprovedRequest(requestDoc, sanitizedReviewer);
};

export default {
    shouldQueueOperation,
    createChangeRequest,
    listChangeRequests,
    getChangeRequestByRequestId,
    getChangeRequestDetailByRequestId,
    approveChangeRequest,
    rejectChangeRequest,
    retryChangeRequest,
    CHANGE_MODULE,
    CHANGE_OPERATION,
    CHANGE_STATUS,
};
