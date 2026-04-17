import Question from '../models/Question.js';
import Essay from '../models/Essay.js';
import Dictionary from '../models/Dictionary.js';
import Topic from '../models/Topic.js';
import Lesson from '../models/Lesson.js';
import Announcement from '../models/Announcement.js';
import Exam from '../models/Exam.js';
import Banner from '../models/Banner.js';
import VideoAd from '../models/VideoAd.js';
import { getApprovalDataConnection } from '../config/approvalDatabase.js';
import { CHANGE_MODULE, CHANGE_OPERATION } from '../models/ChangeRequest.js';
import {
    getMappedTestTargetId,
    upsertChangeTargetMap,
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
import { decodeTextWithAnnotationMarkup } from '../utils/annotationMarkup.js';
import {
    capitalizeFirstCharacter,
    normalizeHtmlContent,
    normalizeMultilineContent,
    normalizeOptionText,
    normalizeQuestionContent,
} from '../utils/textSanitizer.js';
import { buildStoredEssayPayloadWithMarkup, buildStoredQuestionPayloadWithMarkup } from '../utils/questionAnnotationStorage.js';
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

let StagingQuestionModel = null;
let StagingEssayModel = null;
let StagingDictionaryModel = null;
let StagingTopicModel = null;
let StagingLessonModel = null;
let StagingAnnouncementModel = null;
let StagingExamModel = null;
let StagingBannerModel = null;
let StagingVideoAdModel = null;
const isApprovalDebugEnabled = String(process.env.APPROVAL_DEBUG || '').toLowerCase() === 'true';

const sanitizeId = (value) => {
    if (value === null || value === undefined) return '';
    if (typeof value === 'string' || typeof value === 'number') {
        return value.toString().trim();
    }

    // Hỗ trợ cả ObjectId khi dữ liệu lấy từ MongoDB (lean/document).
    if (typeof value === 'object' && typeof value.toString === 'function') {
        const normalizedValue = value.toString().trim();
        return normalizedValue === '[object Object]' ? '' : normalizedValue;
    }

    return '';
};

const normalizeComparableContent = (value) => normalizeQuestionContent(value).toLowerCase();
const normalizeComparableCategory = (value) => sanitizeId(value).toUpperCase();
const DUPLICATE_ACTION = Object.freeze({
    CREATE: 'create',
    UPDATE: 'update',
    EXACT: 'exact',
});

// Chuẩn hóa đáp án để so trùng theo tập đáp án, không phụ thuộc thứ tự hiển thị.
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

const buildQuestionCompareCandidate = (doc = {}) => {
    const id = sanitizeId(doc?._id || doc?.id);
    const content = decodeTextWithAnnotationMarkup(doc?.content || '').text;
    const contentKey = buildMultipleChoiceContentKey(content);
    if (!id || !contentKey) return null;

    const options = sanitizeMultipleChoiceOptionsForCompare(doc?.options || []);
    return {
        id,
        contentKey,
        optionState: buildMultipleChoiceOptionState(options),
        updatedAt: doc?.updatedAt || null,
    };
};

const classifyQuestionDuplicateOnStaging = async ({
    category,
    content,
    options = [],
    excludeId = '',
}) => {
    // Luồng test dùng cùng quy tắc với production để kết quả preview/duyệt nhất quán.
    const normalizedCategory = normalizeComparableCategory(category);
    const normalizedContent = normalizeQuestionContent(content);
    const contentKey = buildMultipleChoiceContentKey(normalizedContent);
    const normalizedExcludeId = sanitizeId(excludeId);
    if (!normalizedCategory || !contentKey) {
        return {
            action: DUPLICATE_ACTION.CREATE,
            targetId: '',
            matchedCandidate: null,
        };
    }

    const QuestionModel = getStagingQuestionModel();
    const candidates = await QuestionModel.find(
        { category: normalizedCategory },
        '_id content options updatedAt'
    )
        .sort({ updatedAt: -1 })
        .lean();
    const sameContentCandidates = candidates
        .map((item) => buildQuestionCompareCandidate(item))
        .filter((item) => item?.contentKey === contentKey && item.id !== normalizedExcludeId);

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
const normalizeDictionaryTerm = (value) => normalizeQuestionContent(value);
const normalizeDictionaryDefinition = (value) => normalizeMultilineContent(value);
const DICTIONARY_BULK_AUTO_ANNOTATE_ACTION = 'bulk_auto_annotate';
const normalizeTopicName = (value) => normalizeQuestionContent(value);
const normalizeLessonName = (value) => normalizeQuestionContent(value);
const normalizeAnnouncementTitle = (value) => normalizeQuestionContent(value);
const normalizeBannerTitle = (value) => normalizeQuestionContent(value);
const normalizeVideoAdTitle = (value) => normalizeQuestionContent(value);
const EXAM_TYPES = new Set(['multiple-choice', 'essay']);
const normalizeExamName = (value) => sanitizeId(value).replace(/\s+/g, ' ').trim();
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

// Chuẩn hóa dữ liệu nội dung câu hỏi trước khi ghi vào server test.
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
const isDifferentDate = (oldValue, newValue) => {
    const oldDate = normalizeAnnouncementDate(oldValue, null);
    const newDate = normalizeAnnouncementDate(newValue, null);
    if (!oldDate && !newDate) return false;
    if (!oldDate || !newDate) return true;
    return oldDate.getTime() !== newDate.getTime();
};
const debugLog = (...args) => {
    if (!isApprovalDebugEnabled) return;
    console.log('[approval-staging]', ...args);
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const createFlexibleRegex = (value) => {
    const escaped = escapeRegex(value.trim());
    const flexibleSpaces = escaped.replace(/\s+/g, '\\s+');
    return new RegExp(`^${flexibleSpaces}$`, 'i');
};

const mapDictionaryDoc = (doc) => {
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
const mapDictionaryAutoAnnotateSnapshotItem = (doc) => {
    if (!doc) return null;
    return {
        id: sanitizeId(doc.id || doc._id),
        term: doc.term || '',
        autoAnnotateEnabled: Boolean(doc.autoAnnotateEnabled),
        updatedAt: doc.updatedAt || null,
    };
};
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

const mapQuestionDoc = (doc) => {
    if (!doc) return null;
    const plainDoc = typeof doc.toObject === 'function' ? doc.toObject() : doc;

    return {
        id: sanitizeId(plainDoc.id || plainDoc._id),
        category: sanitizeId(plainDoc.category),
        topicNumber: Number.isInteger(plainDoc.topicNumber) ? plainDoc.topicNumber : null,
        content: decodeTextWithAnnotationMarkup(plainDoc.content || '').text,
        options: Array.isArray(plainDoc.options)
            ? plainDoc.options.map((option, index) => ({
                key: sanitizeId(option?.key || String.fromCharCode(65 + index)).toUpperCase(),
                text: decodeTextWithAnnotationMarkup(option?.text || '').text,
                isCorrect: Boolean(option?.isCorrect),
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

const mapEssayDoc = (doc) => {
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

const toEditorInfo = (requester = {}) => ({
    id: sanitizeId(requester.id),
    username: sanitizeId(requester.username),
    displayName: sanitizeId(requester.displayName) || sanitizeId(requester.username),
});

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

const mapTopicDoc = (doc) => {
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

const mapLessonDoc = (doc) => {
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

const mapAnnouncementDoc = (doc) => {
    if (!doc) return null;
    const plainDoc = typeof doc.toObject === 'function' ? doc.toObject() : doc;
    return {
        id: sanitizeId(plainDoc.id || plainDoc._id),
        title: sanitizeId(plainDoc.title),
        targetUrl: sanitizeId(plainDoc.targetUrl),
        type: sanitizeId(plainDoc.type),
        isActive: Boolean(plainDoc.isActive),
        priority: Number.isInteger(plainDoc.priority) ? plainDoc.priority : null,
        startDate: plainDoc.startDate || null,
        endDate: plainDoc.endDate || null,
        autoStartExecutedAt: plainDoc.autoStartExecutedAt || null,
        autoEndExecutedAt: plainDoc.autoEndExecutedAt || null,
        createdAt: plainDoc.createdAt || null,
        updatedAt: plainDoc.updatedAt || null,
    };
};

const mapBannerDoc = (doc) => {
    if (!doc) return null;
    const plainDoc = typeof doc.toObject === 'function' ? doc.toObject() : doc;
    return {
        id: sanitizeId(plainDoc.id || plainDoc._id),
        title: sanitizeId(plainDoc.title),
        description: sanitizeId(plainDoc.description),
        imageUrl: sanitizeId(plainDoc.imageUrl),
        linkUrl: sanitizeId(plainDoc.linkUrl),
        isActive: Boolean(plainDoc.isActive),
        priority: Number.isInteger(plainDoc.priority) ? plainDoc.priority : null,
        startDate: plainDoc.startDate || null,
        endDate: plainDoc.endDate || null,
        autoStartExecutedAt: plainDoc.autoStartExecutedAt || null,
        autoEndExecutedAt: plainDoc.autoEndExecutedAt || null,
        createdAt: plainDoc.createdAt || null,
        updatedAt: plainDoc.updatedAt || null,
    };
};

const mapVideoAdDoc = (doc) => {
    if (!doc) return null;
    const plainDoc = typeof doc.toObject === 'function' ? doc.toObject() : doc;
    return {
        id: sanitizeId(plainDoc.id || plainDoc._id),
        title: sanitizeId(plainDoc.title),
        description: sanitizeId(plainDoc.description),
        videoUrl: sanitizeId(plainDoc.videoUrl),
        linkUrl: sanitizeId(plainDoc.linkUrl),
        isActive: Boolean(plainDoc.isActive),
        priority: Number.isInteger(plainDoc.priority) ? plainDoc.priority : null,
        startDate: plainDoc.startDate || null,
        endDate: plainDoc.endDate || null,
        autoStartExecutedAt: plainDoc.autoStartExecutedAt || null,
        autoEndExecutedAt: plainDoc.autoEndExecutedAt || null,
        createdAt: plainDoc.createdAt || null,
        updatedAt: plainDoc.updatedAt || null,
    };
};

const mapExamDoc = (doc) => {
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
        questions,
        questionCount: questions.length,
        createdAt: plainDoc.createdAt || null,
        updatedAt: plainDoc.updatedAt || null,
    };
};

const stageCreateQuestion = async ({ category, payload, requester }) => {
    const normalizedCategory = sanitizeId(category || payload?.category);
    if (!normalizedCategory) {
        const error = new Error('Thiếu category khi lưu dữ liệu test cho question.');
        error.status = 400;
        throw error;
    }

    const QuestionModel = getStagingQuestionModel();
    const editorInfo = toEditorInfo(requester);
    const sanitizedPayload = normalizeQuestionPayloadForSave(payload);
    const duplicateDecision = await classifyQuestionDuplicateOnStaging({
        category: normalizedCategory,
        content: sanitizedPayload.content,
        options: sanitizedPayload.options,
    });

    if (duplicateDecision.action !== DUPLICATE_ACTION.CREATE) {
        const stagedUpdated = await stageUpdateQuestion({
            category: normalizedCategory,
            targetId: duplicateDecision.targetId,
            payload: sanitizedPayload,
            requester,
            options: { skipDuplicateValidation: true },
        });

        return {
            resolvedOperation: CHANGE_OPERATION.UPDATE,
            testTargetId: stagedUpdated.testTargetId,
            before: stagedUpdated.before,
            after: stagedUpdated.after,
        };
    }

    const storedPayload = buildStoredQuestionPayloadWithMarkup({
        content: sanitizedPayload.content,
        explanation: sanitizedPayload.explanation,
        options: sanitizedPayload.options,
        annotations: sanitizedPayload.annotations,
    });
    const createdDoc = await QuestionModel.create({
        ...sanitizedPayload,
        ...storedPayload,
        category: normalizedCategory,
        lastEditedBy: editorInfo,
    });

    return {
        resolvedOperation: CHANGE_OPERATION.CREATE,
        testTargetId: sanitizeId(createdDoc?.id || createdDoc?._id),
        before: null,
        after: createdDoc,
    };
};

const stageCreateEssay = async ({ payload, requester }) => {
    const normalizedCategory = sanitizeId(payload?.category);
    if (!normalizedCategory) {
        const error = new Error('Thiếu category khi lưu dữ liệu test cho essay.');
        error.status = 400;
        throw error;
    }

    const EssayModel = getStagingEssayModel();
    const editorInfo = toEditorInfo(requester);
    const sanitizedPayload = normalizeEssayPayloadForSave(payload);
    const storedPayload = buildStoredEssayPayloadWithMarkup({
        content: sanitizedPayload.content,
        annotations: sanitizedPayload.annotations,
    });
    const createdDoc = await EssayModel.create({
        ...sanitizedPayload,
        ...storedPayload,
        category: normalizedCategory,
        lastEditedBy: editorInfo,
    });
    return createdDoc;
};

const upsertResolvedMap = async (module, productionTargetId, testTargetId) => {
    const normalizedProductionTargetId = sanitizeId(productionTargetId);
    const normalizedTestTargetId = sanitizeId(testTargetId);
    if (!normalizedProductionTargetId || !normalizedTestTargetId) return;

    await upsertChangeTargetMap({
        module,
        productionTargetId: normalizedProductionTargetId,
        testTargetId: normalizedTestTargetId,
    });
};

const findQuestionTestId = async ({ category, content }) => {
    const normalizedCategory = normalizeComparableCategory(category);
    const normalizedContent = normalizeComparableContent(content);
    if (!normalizedCategory || !normalizedContent) return '';

    const QuestionModel = getStagingQuestionModel();

    // Không giới hạn 200 bản ghi để tránh bỏ sót câu cũ trên server test.
    const candidates = await QuestionModel.find({ category: normalizedCategory }, '_id category content options updatedAt')
        .sort({ updatedAt: -1 })
        .lean();

    const contentMatched = candidates.filter((item) => {
        const decoded = decodeTextWithAnnotationMarkup(item?.content || '').text;
        return normalizeComparableContent(decoded) === normalizedContent;
    });
    debugLog('findQuestionTestId', {
        category: normalizedCategory,
        candidates: candidates.length,
        contentMatched: contentMatched.length,
    });

    if (contentMatched.length === 0) return '';
    // Tiêu chí trùng hiện tại chỉ còn category + content chuẩn hóa.
    // Lấy bản ghi mới nhất theo thứ tự sort để đảm bảo kết quả xác định.
    debugLog('findQuestionTestId contentMatched', contentMatched[0]?._id?.toString());
    return sanitizeId(contentMatched[0]?._id);
};

const findEssayTestIdByContent = async (category, content) => {
    const normalizedContent = normalizeComparableContent(content);
    if (!normalizedContent) return '';

    const EssayModel = getStagingEssayModel();
    const filter = {};
    const normalizedCategory = sanitizeId(category);
    if (normalizedCategory) {
        filter.category = normalizedCategory;
    }

    // Không giới hạn 200 bản ghi để tránh bỏ sót câu cũ trên server test.
    const candidates = await EssayModel.find(filter, '_id content updatedAt')
        .sort({ updatedAt: -1 })
        .lean();

    const matched = candidates.find((item) => {
        const decodedContent = decodeTextWithAnnotationMarkup(item?.content || '').text;
        return normalizeComparableContent(decodedContent) === normalizedContent;
    });

    return sanitizeId(matched?._id);
};

const resolveQuestionTestTargetId = async ({ targetId, category, payload = null }) => {
    const normalizedTargetId = sanitizeId(targetId);
    if (!normalizedTargetId) {
        const error = new Error('Thiếu targetId khi lưu dữ liệu test.');
        error.status = 400;
        throw error;
    }

    const QuestionModel = getStagingQuestionModel();
    const mappedTargetId = sanitizeId(await getMappedTestTargetId(CHANGE_MODULE.QUESTION, normalizedTargetId));
    debugLog('resolveQuestionTestTargetId input', {
        normalizedTargetId,
        category: normalizeComparableCategory(category || payload?.category),
        hasPayload: Boolean(payload),
        mappedTargetId,
    });
    if (mappedTargetId) {
        const hasMappedDoc = await QuestionModel.exists({ _id: mappedTargetId });
        if (hasMappedDoc) return mappedTargetId;
    }

    const hasDirectDoc = await QuestionModel.exists({ _id: normalizedTargetId });
    if (hasDirectDoc) {
        await upsertResolvedMap(CHANGE_MODULE.QUESTION, normalizedTargetId, normalizedTargetId);
        return normalizedTargetId;
    }

    const payloadContent = sanitizeId(payload?.content);
    if (payloadContent) {
        const foundByPayloadFingerprintId = await findQuestionTestId({
            category: category || payload?.category,
            content: payloadContent,
        });
        if (foundByPayloadFingerprintId) {
            await upsertResolvedMap(CHANGE_MODULE.QUESTION, normalizedTargetId, foundByPayloadFingerprintId);
            return foundByPayloadFingerprintId;
        }
    }

    // Fallback cuối: đọc dữ liệu production rồi tìm document tương ứng bên test
    // bằng bộ khóa category + content.
    const ProductionQuestionModel = getProductionQuestionModel();
    const productionDoc = await ProductionQuestionModel.findById(normalizedTargetId, 'category content');
    if (productionDoc) {
        const productionContent = decodeTextWithAnnotationMarkup(productionDoc.content || '').text;
        const foundByProductionFingerprintId = await findQuestionTestId({
            category: productionDoc.category || '',
            content: productionContent,
        });
        if (foundByProductionFingerprintId) {
            await upsertResolvedMap(CHANGE_MODULE.QUESTION, normalizedTargetId, foundByProductionFingerprintId);
            return foundByProductionFingerprintId;
        }
    }

    return '';
};

const resolveEssayTestTargetId = async ({ targetId, payload = null }) => {
    const normalizedTargetId = sanitizeId(targetId);
    if (!normalizedTargetId) {
        const error = new Error('Thiếu targetId khi lưu dữ liệu test.');
        error.status = 400;
        throw error;
    }

    const EssayModel = getStagingEssayModel();
    const mappedTargetId = sanitizeId(await getMappedTestTargetId(CHANGE_MODULE.ESSAY, normalizedTargetId));
    if (mappedTargetId) {
        const hasMappedDoc = await EssayModel.exists({ _id: mappedTargetId });
        if (hasMappedDoc) return mappedTargetId;
    }

    const hasDirectDoc = await EssayModel.exists({ _id: normalizedTargetId });
    if (hasDirectDoc) {
        await upsertResolvedMap(CHANGE_MODULE.ESSAY, normalizedTargetId, normalizedTargetId);
        return normalizedTargetId;
    }

    const payloadContent = sanitizeId(payload?.content);
    if (payloadContent) {
        const foundByPayloadContentId = await findEssayTestIdByContent(payload?.category, payloadContent);
        if (foundByPayloadContentId) {
            await upsertResolvedMap(CHANGE_MODULE.ESSAY, normalizedTargetId, foundByPayloadContentId);
            return foundByPayloadContentId;
        }
    }

    const ProductionEssayModel = getProductionEssayModel();
    const productionDoc = await ProductionEssayModel.findById(normalizedTargetId, 'category content');
    if (productionDoc) {
        const foundByProductionContentId = await findEssayTestIdByContent(
            productionDoc.category || '',
            productionDoc.content || ''
        );
        if (foundByProductionContentId) {
            await upsertResolvedMap(CHANGE_MODULE.ESSAY, normalizedTargetId, foundByProductionContentId);
            return foundByProductionContentId;
        }
    }

    return '';
};

const stageUpdateQuestion = async ({ category, targetId, payload, requester, options = {} }) => {
    const QuestionModel = getStagingQuestionModel();
    const editorInfo = toEditorInfo(requester);
    const resolvedTestTargetId = await resolveQuestionTestTargetId({ category, targetId, payload });
    const normalizedCategory = sanitizeId(category || payload?.category);
    if (!resolvedTestTargetId) {
        const error = new Error('Không tìm thấy question trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }

    const sanitizedPayload = normalizeQuestionPayloadForSave(payload);
    if (!options?.skipDuplicateValidation) {
        const duplicateDecision = await classifyQuestionDuplicateOnStaging({
            category: normalizedCategory,
            content: sanitizedPayload.content,
            options: sanitizedPayload.options,
            excludeId: resolvedTestTargetId,
        });
        if (duplicateDecision.action !== DUPLICATE_ACTION.CREATE) {
            const error = new Error('Câu hỏi trắc nghiệm đã tồn tại theo nội dung và đáp án.');
            error.status = 409;
            throw error;
        }
    }

    const storedPayload = buildStoredQuestionPayloadWithMarkup({
        content: sanitizedPayload.content,
        explanation: sanitizedPayload.explanation,
        options: sanitizedPayload.options,
        annotations: sanitizedPayload.annotations,
    });
    const updateData = {
        ...sanitizedPayload,
        ...storedPayload,
        lastEditedBy: editorInfo,
    };
    if (normalizedCategory) {
        updateData.category = normalizedCategory;
    }

    const beforeDoc = await QuestionModel.findById(resolvedTestTargetId).lean();
    const updatedDoc = await QuestionModel.findByIdAndUpdate(resolvedTestTargetId, updateData, { new: true });
    if (!updatedDoc) {
        const error = new Error('Không tìm thấy question trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }

    return {
        testTargetId: resolvedTestTargetId,
        before: beforeDoc,
        after: updatedDoc,
    };
};

const stageDeleteQuestion = async ({ targetId }) => {
    const QuestionModel = getStagingQuestionModel();
    const resolvedTestTargetId = await resolveQuestionTestTargetId({ targetId });
    if (!resolvedTestTargetId) {
        const error = new Error('Không tìm thấy question trên server test để xóa.');
        error.status = 404;
        throw error;
    }

    const deletedDoc = await QuestionModel.findByIdAndDelete(resolvedTestTargetId);
    if (!deletedDoc) {
        const error = new Error('Không tìm thấy question trên server test để xóa.');
        error.status = 404;
        throw error;
    }

    return {
        testTargetId: resolvedTestTargetId,
        before: deletedDoc,
    };
};

const stageUpdateEssay = async ({ targetId, payload, requester }) => {
    const EssayModel = getStagingEssayModel();
    const editorInfo = toEditorInfo(requester);
    const resolvedTestTargetId = await resolveEssayTestTargetId({ targetId, payload });
    if (!resolvedTestTargetId) {
        const error = new Error('Không tìm thấy essay trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }

    const sanitizedPayload = normalizeEssayPayloadForSave(payload);
    const storedPayload = buildStoredEssayPayloadWithMarkup({
        content: sanitizedPayload.content,
        annotations: sanitizedPayload.annotations,
    });
    const updateData = {
        ...sanitizedPayload,
        ...storedPayload,
        lastEditedBy: editorInfo,
    };

    const beforeDoc = await EssayModel.findById(resolvedTestTargetId).lean();
    const updatedDoc = await EssayModel.findByIdAndUpdate(resolvedTestTargetId, updateData, { new: true });
    if (!updatedDoc) {
        const error = new Error('Không tìm thấy essay trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }

    return {
        testTargetId: resolvedTestTargetId,
        before: beforeDoc,
        after: updatedDoc,
    };
};

const stageDeleteEssay = async ({ targetId }) => {
    const EssayModel = getStagingEssayModel();
    const resolvedTestTargetId = await resolveEssayTestTargetId({ targetId });
    if (!resolvedTestTargetId) {
        const error = new Error('Không tìm thấy essay trên server test để xóa.');
        error.status = 404;
        throw error;
    }

    const deletedDoc = await EssayModel.findByIdAndDelete(resolvedTestTargetId);
    if (!deletedDoc) {
        const error = new Error('Không tìm thấy essay trên server test để xóa.');
        error.status = 404;
        throw error;
    }

    return {
        testTargetId: resolvedTestTargetId,
        before: deletedDoc,
    };
};

const checkDuplicateDictionaryTerm = async (DictionaryModel, term, excludeId = '') => {
    const normalizedTerm = normalizeDictionaryTerm(term);
    if (!normalizedTerm) return false;

    const query = {
        term: { $regex: createFlexibleRegex(normalizedTerm) },
    };

    const normalizedExcludeId = sanitizeId(excludeId);
    if (normalizedExcludeId) {
        query._id = { $ne: normalizedExcludeId };
    }

    const exists = await DictionaryModel.exists(query);
    return Boolean(exists);
};

const findDictionaryTestIdByTerm = async (term) => {
    const normalizedTerm = normalizeDictionaryTerm(term);
    if (!normalizedTerm) return '';

    const DictionaryModel = getStagingDictionaryModel();
    const found = await DictionaryModel.findOne({
        term: { $regex: createFlexibleRegex(normalizedTerm) },
    }).sort({ updatedAt: -1 });

    return sanitizeId(found?._id);
};

const resolveDictionaryTestTargetId = async ({ targetId, payload = null }) => {
    const normalizedTargetId = sanitizeId(targetId);
    if (!normalizedTargetId) {
        const error = new Error('Thiếu targetId khi lưu dữ liệu test.');
        error.status = 400;
        throw error;
    }

    const DictionaryModel = getStagingDictionaryModel();
    const mappedTargetId = sanitizeId(await getMappedTestTargetId(CHANGE_MODULE.DICTIONARY, normalizedTargetId));
    if (mappedTargetId) {
        const hasMappedDoc = await DictionaryModel.exists({ _id: mappedTargetId });
        if (hasMappedDoc) return mappedTargetId;
    }

    const hasDirectDoc = await DictionaryModel.exists({ _id: normalizedTargetId });
    if (hasDirectDoc) {
        await upsertResolvedMap(CHANGE_MODULE.DICTIONARY, normalizedTargetId, normalizedTargetId);
        return normalizedTargetId;
    }

    const payloadTerm = sanitizeId(payload?.term);
    if (payloadTerm) {
        const foundByPayloadTerm = await findDictionaryTestIdByTerm(payloadTerm);
        if (foundByPayloadTerm) {
            await upsertResolvedMap(CHANGE_MODULE.DICTIONARY, normalizedTargetId, foundByPayloadTerm);
            return foundByPayloadTerm;
        }
    }

    const ProductionDictionaryModel = getProductionDictionaryModel();
    const productionDoc = await ProductionDictionaryModel.findById(normalizedTargetId, 'term');
    if (productionDoc?.term) {
        const foundByProductionTerm = await findDictionaryTestIdByTerm(productionDoc.term);
        if (foundByProductionTerm) {
            await upsertResolvedMap(CHANGE_MODULE.DICTIONARY, normalizedTargetId, foundByProductionTerm);
            return foundByProductionTerm;
        }
    }

    return '';
};

const checkDuplicateTopicName = async (TopicModel, category, topicName, excludeId = '') => {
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

const findTopicTestIdByName = async (category, topicName) => {
    const normalizedCategory = sanitizeId(category);
    const normalizedTopicName = normalizeTopicName(topicName);
    if (!normalizedCategory || !normalizedTopicName) return '';

    const TopicModel = getStagingTopicModel();
    const foundDoc = await TopicModel.findOne({
        category: normalizedCategory,
        topicName: { $regex: createFlexibleRegex(normalizedTopicName) },
    }).sort({ updatedAt: -1 });

    return sanitizeId(foundDoc?._id);
};

const resolveTopicTestTargetId = async ({ targetId, category = '', payload = null }) => {
    const normalizedTargetId = sanitizeId(targetId);
    if (!normalizedTargetId) {
        const error = new Error('Thiếu targetId khi lưu dữ liệu test.');
        error.status = 400;
        throw error;
    }

    const TopicModel = getStagingTopicModel();
    const mappedTargetId = sanitizeId(await getMappedTestTargetId(CHANGE_MODULE.TOPIC, normalizedTargetId));
    if (mappedTargetId) {
        const hasMappedDoc = await TopicModel.exists({ _id: mappedTargetId });
        if (hasMappedDoc) return mappedTargetId;
    }

    const hasDirectDoc = await TopicModel.exists({ _id: normalizedTargetId });
    if (hasDirectDoc) {
        await upsertResolvedMap(CHANGE_MODULE.TOPIC, normalizedTargetId, normalizedTargetId);
        return normalizedTargetId;
    }

    const payloadTopicName = sanitizeId(payload?.topicName);
    const payloadCategory = sanitizeId(category || payload?.category);
    if (payloadTopicName && payloadCategory) {
        const foundByPayload = await findTopicTestIdByName(payloadCategory, payloadTopicName);
        if (foundByPayload) {
            await upsertResolvedMap(CHANGE_MODULE.TOPIC, normalizedTargetId, foundByPayload);
            return foundByPayload;
        }
    }

    const ProductionTopicModel = getProductionTopicModel();
    const productionDoc = await ProductionTopicModel.findById(normalizedTargetId, 'category topicName');
    if (productionDoc?.topicName && productionDoc?.category) {
        const foundByProduction = await findTopicTestIdByName(productionDoc.category, productionDoc.topicName);
        if (foundByProduction) {
            await upsertResolvedMap(CHANGE_MODULE.TOPIC, normalizedTargetId, foundByProduction);
            return foundByProduction;
        }
    }

    return '';
};

const resolveTopicTestIdByAnySource = async (topicId) => {
    const normalizedTopicId = sanitizeId(topicId);
    if (!normalizedTopicId) return '';

    const TopicModel = getStagingTopicModel();
    const hasDirectDoc = await TopicModel.exists({ _id: normalizedTopicId });
    if (hasDirectDoc) return normalizedTopicId;

    const mappedTestId = sanitizeId(await getMappedTestTargetId(CHANGE_MODULE.TOPIC, normalizedTopicId));
    if (mappedTestId) {
        const hasMappedDoc = await TopicModel.exists({ _id: mappedTestId });
        if (hasMappedDoc) return mappedTestId;
    }

    return '';
};

const parseLessonOrder = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const parsed = Number.parseInt(value, 10);
    if (!Number.isInteger(parsed)) return null;
    return parsed;
};

const checkDuplicateLessonName = async (LessonModel, topicId, lessonName, excludeId = '') => {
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

const checkDuplicateLessonOrder = async (LessonModel, topicId, order, excludeId = '') => {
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

const findLessonTestId = async ({ topicId, lessonName = '', order = null }) => {
    const normalizedTopicId = sanitizeId(topicId);
    if (!normalizedTopicId) return '';

    const LessonModel = getStagingLessonModel();
    const normalizedLessonName = normalizeLessonName(lessonName);
    if (normalizedLessonName) {
        const foundByName = await LessonModel.findOne({
            topicId: normalizedTopicId,
            lessonName: { $regex: createFlexibleRegex(normalizedLessonName) },
        }).sort({ updatedAt: -1 });
        if (foundByName) return sanitizeId(foundByName._id);
    }

    const normalizedOrder = parseLessonOrder(order);
    if (normalizedOrder !== null) {
        const foundByOrder = await LessonModel.findOne({
            topicId: normalizedTopicId,
            order: normalizedOrder,
        }).sort({ updatedAt: -1 });
        if (foundByOrder) return sanitizeId(foundByOrder._id);
    }

    return '';
};

const resolveLessonTestTargetId = async ({ targetId, payload = null }) => {
    const normalizedTargetId = sanitizeId(targetId);
    if (!normalizedTargetId) {
        const error = new Error('Thiếu targetId khi lưu dữ liệu test.');
        error.status = 400;
        throw error;
    }

    const LessonModel = getStagingLessonModel();
    const mappedTargetId = sanitizeId(await getMappedTestTargetId(CHANGE_MODULE.LESSON, normalizedTargetId));
    if (mappedTargetId) {
        const hasMappedDoc = await LessonModel.exists({ _id: mappedTargetId });
        if (hasMappedDoc) return mappedTargetId;
    }

    const hasDirectDoc = await LessonModel.exists({ _id: normalizedTargetId });
    if (hasDirectDoc) {
        await upsertResolvedMap(CHANGE_MODULE.LESSON, normalizedTargetId, normalizedTargetId);
        return normalizedTargetId;
    }

    const payloadTopicId = await resolveTopicTestIdByAnySource(payload?.topicId);
    if (payloadTopicId) {
        const foundByPayload = await findLessonTestId({
            topicId: payloadTopicId,
            lessonName: payload?.lessonName,
            order: payload?.order,
        });
        if (foundByPayload) {
            await upsertResolvedMap(CHANGE_MODULE.LESSON, normalizedTargetId, foundByPayload);
            return foundByPayload;
        }
    }

    const ProductionLessonModel = getProductionLessonModel();
    const productionDoc = await ProductionLessonModel.findById(normalizedTargetId, 'topicId lessonName order');
    if (productionDoc) {
        const mappedTopicId = await resolveTopicTestIdByAnySource(productionDoc.topicId);
        if (mappedTopicId) {
            const foundByProduction = await findLessonTestId({
                topicId: mappedTopicId,
                lessonName: productionDoc.lessonName || '',
                order: productionDoc.order,
            });
            if (foundByProduction) {
                await upsertResolvedMap(CHANGE_MODULE.LESSON, normalizedTargetId, foundByProduction);
                return foundByProduction;
            }
        }
    }

    return '';
};

const stageCreateTopic = async ({ category, payload }) => {
    const TopicModel = getStagingTopicModel();
    const normalizedCategory = sanitizeId(category || payload?.category);
    if (!normalizedCategory) {
        const error = new Error('Thiếu category khi lưu dữ liệu test cho topic.');
        error.status = 400;
        throw error;
    }

    const normalizedTopicName = normalizeTopicName(payload?.topicName);
    if (!normalizedTopicName) {
        const error = new Error('Tên chủ đề không được để trống.');
        error.status = 400;
        throw error;
    }

    const duplicated = await checkDuplicateTopicName(TopicModel, normalizedCategory, normalizedTopicName);
    if (duplicated) {
        const error = new Error(`Tên chủ đề "${normalizedTopicName}" đã tồn tại.`);
        error.status = 400;
        throw error;
    }

    const createdDoc = await TopicModel.create({
        topicName: normalizedTopicName,
        category: normalizedCategory,
        description: payload?.description || '',
    });

    return createdDoc;
};

const stageUpdateTopic = async ({ category, targetId, payload }) => {
    const TopicModel = getStagingTopicModel();
    const resolvedTestTargetId = await resolveTopicTestTargetId({ targetId, category, payload });
    if (!resolvedTestTargetId) {
        const error = new Error('Không tìm thấy chủ đề trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }

    const beforeDoc = await TopicModel.findById(resolvedTestTargetId).lean();
    if (!beforeDoc) {
        const error = new Error('Không tìm thấy chủ đề trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }

    const updateData = {};
    if (Object.prototype.hasOwnProperty.call(payload || {}, 'topicName')) {
        const normalizedTopicName = normalizeTopicName(payload?.topicName);
        if (!normalizedTopicName) {
            const error = new Error('Tên chủ đề không được để trống.');
            error.status = 400;
            throw error;
        }

        const topicCategory = sanitizeId(category || payload?.category || beforeDoc.category);
        const duplicated = await checkDuplicateTopicName(
            TopicModel,
            topicCategory,
            normalizedTopicName,
            resolvedTestTargetId
        );
        if (duplicated) {
            const error = new Error(`Tên chủ đề "${normalizedTopicName}" đã tồn tại.`);
            error.status = 400;
            throw error;
        }
        updateData.topicName = normalizedTopicName;
    }

    if (Object.prototype.hasOwnProperty.call(payload || {}, 'description')) {
        updateData.description = payload?.description || '';
    }

    const normalizedCategory = sanitizeId(category || payload?.category || beforeDoc.category);
    if (normalizedCategory) {
        updateData.category = normalizedCategory;
    }

    const updatedDoc = await TopicModel.findByIdAndUpdate(resolvedTestTargetId, updateData, { new: true });
    if (!updatedDoc) {
        const error = new Error('Không tìm thấy chủ đề trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }

    return {
        testTargetId: resolvedTestTargetId,
        before: beforeDoc,
        after: updatedDoc,
    };
};

const stageDeleteTopic = async ({ targetId }) => {
    const TopicModel = getStagingTopicModel();
    const LessonModel = getStagingLessonModel();
    const resolvedTestTargetId = await resolveTopicTestTargetId({ targetId });
    if (!resolvedTestTargetId) {
        const error = new Error('Không tìm thấy chủ đề trên server test để xóa.');
        error.status = 404;
        throw error;
    }

    // Chụp lại danh sách bài học để có dữ liệu rollback nếu request bị từ chối.
    const deletedLessons = await LessonModel.find({ topicId: resolvedTestTargetId }).lean();
    // Xóa bài học trước khi xóa chủ đề để không tạo dữ liệu mồ côi.
    await LessonModel.deleteMany({ topicId: resolvedTestTargetId });

    const deletedDoc = await TopicModel.findByIdAndDelete(resolvedTestTargetId);
    if (!deletedDoc) {
        const error = new Error('Không tìm thấy chủ đề trên server test để xóa.');
        error.status = 404;
        throw error;
    }

    return {
        testTargetId: resolvedTestTargetId,
        before: deletedDoc,
        deletedLessons,
    };
};

const stageCreateLesson = async ({ category, topicId, payload }) => {
    const LessonModel = getStagingLessonModel();
    const normalizedCategory = sanitizeId(category || payload?.category);
    const resolvedTopicId = await resolveTopicTestIdByAnySource(topicId || payload?.topicId);
    if (!normalizedCategory || !resolvedTopicId) {
        const error = new Error('Thiếu category hoặc topicId khi lưu dữ liệu test cho lesson.');
        error.status = 400;
        throw error;
    }

    const normalizedLessonName = normalizeLessonName(payload?.lessonName);
    if (!normalizedLessonName) {
        const error = new Error('Tên bài học không được để trống.');
        error.status = 400;
        throw error;
    }

    const duplicatedName = await checkDuplicateLessonName(
        LessonModel,
        resolvedTopicId,
        normalizedLessonName
    );
    if (duplicatedName) {
        const error = new Error(`Tên bài học "${normalizedLessonName}" đã tồn tại.`);
        error.status = 400;
        throw error;
    }

    const normalizedOrder = parseLessonOrder(payload?.order);
    let finalOrder = normalizedOrder;
    if (finalOrder === null) {
        const lastLesson = await LessonModel.findOne({ topicId: resolvedTopicId }).sort({ order: -1 });
        finalOrder = Number.isInteger(lastLesson?.order) ? lastLesson.order + 1 : 1;
    }

    const duplicatedOrder = await checkDuplicateLessonOrder(
        LessonModel,
        resolvedTopicId,
        finalOrder
    );
    if (duplicatedOrder) {
        const error = new Error(`Thứ tự ${finalOrder} đã được sử dụng bởi bài học khác.`);
        error.status = 400;
        throw error;
    }

    const createdDoc = await LessonModel.create({
        lessonName: normalizedLessonName,
        order: finalOrder,
        topicId: resolvedTopicId,
        category: normalizedCategory,
        description: payload?.description || '',
        content: normalizeHtmlContent(payload?.content || ''),
        imageUrl: payload?.imageUrl || '',
    });

    return createdDoc;
};

const stageUpdateLesson = async ({ category, topicId, targetId, payload }) => {
    const LessonModel = getStagingLessonModel();
    const resolvedTestTargetId = await resolveLessonTestTargetId({ targetId, payload: { ...payload, topicId } });
    if (!resolvedTestTargetId) {
        const error = new Error('Không tìm thấy bài học trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }

    const beforeDoc = await LessonModel.findById(resolvedTestTargetId).lean();
    if (!beforeDoc) {
        const error = new Error('Không tìm thấy bài học trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }

    const candidateTopicId = sanitizeId(payload?.topicId || topicId || beforeDoc.topicId);
    const resolvedTopicId = await resolveTopicTestIdByAnySource(candidateTopicId);
    if (!resolvedTopicId) {
        const error = new Error('Không tìm thấy chủ đề trên server test để cập nhật bài học.');
        error.status = 404;
        throw error;
    }

    const updateData = {
        topicId: resolvedTopicId,
    };

    if (Object.prototype.hasOwnProperty.call(payload || {}, 'lessonName')) {
        const normalizedLessonName = normalizeLessonName(payload?.lessonName);
        if (!normalizedLessonName) {
            const error = new Error('Tên bài học không được để trống.');
            error.status = 400;
            throw error;
        }

        const duplicatedName = await checkDuplicateLessonName(
            LessonModel,
            resolvedTopicId,
            normalizedLessonName,
            resolvedTestTargetId
        );
        if (duplicatedName) {
            const error = new Error(`Tên bài học "${normalizedLessonName}" đã tồn tại.`);
            error.status = 400;
            throw error;
        }

        updateData.lessonName = normalizedLessonName;
    }

    if (Object.prototype.hasOwnProperty.call(payload || {}, 'description')) {
        updateData.description = payload?.description || '';
    }
    if (Object.prototype.hasOwnProperty.call(payload || {}, 'content')) {
        updateData.content = normalizeHtmlContent(payload?.content || '');
    }
    if (Object.prototype.hasOwnProperty.call(payload || {}, 'imageUrl')) {
        updateData.imageUrl = payload?.imageUrl || '';
    }

    if (Object.prototype.hasOwnProperty.call(payload || {}, 'order')) {
        const normalizedOrder = parseLessonOrder(payload?.order);
        if (normalizedOrder === null) {
            const error = new Error('Thứ tự bài học không hợp lệ.');
            error.status = 400;
            throw error;
        }

        const duplicatedOrder = await checkDuplicateLessonOrder(
            LessonModel,
            resolvedTopicId,
            normalizedOrder,
            resolvedTestTargetId
        );
        if (duplicatedOrder) {
            const error = new Error(`Thứ tự ${normalizedOrder} đã được sử dụng bởi bài học khác.`);
            error.status = 400;
            throw error;
        }

        updateData.order = normalizedOrder;
    }

    const normalizedCategory = sanitizeId(category || payload?.category || beforeDoc.category);
    if (normalizedCategory) {
        updateData.category = normalizedCategory;
    }

    const updatedDoc = await LessonModel.findByIdAndUpdate(resolvedTestTargetId, updateData, { new: true });
    if (!updatedDoc) {
        const error = new Error('Không tìm thấy bài học trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }

    return {
        testTargetId: resolvedTestTargetId,
        before: beforeDoc,
        after: updatedDoc,
    };
};

const stageDeleteLesson = async ({ topicId, targetId, payload = null }) => {
    const LessonModel = getStagingLessonModel();
    const resolvedTestTargetId = await resolveLessonTestTargetId({ targetId, payload: { ...payload, topicId } });
    if (!resolvedTestTargetId) {
        const error = new Error('Không tìm thấy bài học trên server test để xóa.');
        error.status = 404;
        throw error;
    }

    const deletedDoc = await LessonModel.findByIdAndDelete(resolvedTestTargetId);
    if (!deletedDoc) {
        const error = new Error('Không tìm thấy bài học trên server test để xóa.');
        error.status = 404;
        throw error;
    }

    return {
        testTargetId: resolvedTestTargetId,
        before: deletedDoc,
    };
};

const findExamTestIdByIdentity = async ({ category, type, name, excludeId = '' }) => {
    const normalizedCategory = sanitizeId(category);
    const normalizedType = normalizeExamType(type, 'multiple-choice');
    const normalizedName = normalizeExamName(name);
    if (!normalizedCategory || !normalizedName) return '';

    const ExamModel = getStagingExamModel();
    const query = {
        category: normalizedCategory,
        type: normalizedType,
        name: { $regex: createFlexibleRegex(normalizedName) },
    };

    const normalizedExcludeId = sanitizeId(excludeId);
    if (normalizedExcludeId) {
        query._id = { $ne: normalizedExcludeId };
    }

    const matchedDoc = await ExamModel.findOne(query).sort({ updatedAt: -1 });
    return sanitizeId(matchedDoc?._id);
};

const ensureNoDuplicateExamNameOnTest = async ({ category, type, name, excludeId = '' }) => {
    const duplicatedId = await findExamTestIdByIdentity({ category, type, name, excludeId });
    if (!duplicatedId) return;

    const error = new Error('Tên bộ đề đã tồn tại trên server test.');
    error.status = 409;
    throw error;
};

const assertUniqueExamQuestionsOnTest = async ({ category, type, questions = [] }) => {
    const normalizedCategory = sanitizeId(category);
    const normalizedType = normalizeExamType(type, 'multiple-choice');
    const normalizedQuestions = normalizeExamQuestions(questions);

    const questionModel = normalizedType === 'essay'
        ? getStagingEssayModel()
        : getStagingQuestionModel();
    const questionIds = normalizedQuestions.map((item) => item.questionId);

    const matchedQuestions = await questionModel.find(
        { _id: { $in: questionIds }, category: normalizedCategory },
        '_id content'
    ).lean();

    if (matchedQuestions.length !== questionIds.length) {
        const error = new Error('Danh sách câu hỏi của bộ đề có phần tử không tồn tại hoặc sai danh mục.');
        error.status = 400;
        throw error;
    }

    const questionMap = new Map(
        matchedQuestions.map((item) => [sanitizeId(item?._id), item])
    );
    const usedContent = new Set();

    for (const item of normalizedQuestions) {
        const currentQuestion = questionMap.get(item.questionId);
        if (!currentQuestion) continue;

        const decodedContent = decodeTextWithAnnotationMarkup(currentQuestion.content || '').text;
        const contentKey = normalizeComparableContent(decodedContent);
        if (!contentKey) continue;

        if (usedContent.has(contentKey)) {
            const error = new Error('Danh sách câu hỏi của bộ đề chứa nội dung trùng nhau sau khi chuẩn hóa.');
            error.status = 400;
            throw error;
        }
        usedContent.add(contentKey);
    }

    return normalizedQuestions;
};

const resolveExamTestTargetId = async ({ targetId, category = '', payload = null }) => {
    const normalizedTargetId = sanitizeId(targetId);
    if (!normalizedTargetId) {
        const error = new Error('Thiếu targetId khi lưu dữ liệu test cho bộ đề.');
        error.status = 400;
        throw error;
    }

    const ExamModel = getStagingExamModel();
    const mappedTargetId = sanitizeId(await getMappedTestTargetId(CHANGE_MODULE.EXAM, normalizedTargetId));
    if (mappedTargetId) {
        const hasMappedDoc = await ExamModel.exists({ _id: mappedTargetId });
        if (hasMappedDoc) return mappedTargetId;
    }

    const hasDirectDoc = await ExamModel.exists({ _id: normalizedTargetId });
    if (hasDirectDoc) {
        await upsertResolvedMap(CHANGE_MODULE.EXAM, normalizedTargetId, normalizedTargetId);
        return normalizedTargetId;
    }

    const payloadCategory = sanitizeId(category || payload?.category);
    const payloadType = normalizeExamType(payload?.type, 'multiple-choice');
    const payloadName = normalizeExamName(payload?.name);
    if (payloadCategory && payloadName) {
        const foundByPayload = await findExamTestIdByIdentity({
            category: payloadCategory,
            type: payloadType,
            name: payloadName,
        });
        if (foundByPayload) {
            await upsertResolvedMap(CHANGE_MODULE.EXAM, normalizedTargetId, foundByPayload);
            return foundByPayload;
        }
    }

    const ProductionExamModel = getProductionExamModel();
    const productionDoc = await ProductionExamModel.findById(normalizedTargetId, 'name category type');
    if (productionDoc?.name && productionDoc?.category) {
        const foundByProduction = await findExamTestIdByIdentity({
            category: productionDoc.category,
            type: productionDoc.type || 'multiple-choice',
            name: productionDoc.name,
        });
        if (foundByProduction) {
            await upsertResolvedMap(CHANGE_MODULE.EXAM, normalizedTargetId, foundByProduction);
            return foundByProduction;
        }
    }

    return '';
};

const stageCreateExam = async ({ category, payload = {} }) => {
    const ExamModel = getStagingExamModel();
    const normalizedCategory = sanitizeId(category || payload?.category);
    const normalizedType = normalizeExamType(payload?.type, 'multiple-choice');
    const normalizedName = normalizeExamName(payload?.name);
    const normalizedTime = normalizeExamTime(payload?.time, 7200);

    if (!normalizedCategory) {
        const error = new Error('Thiếu category khi lưu dữ liệu test cho bộ đề.');
        error.status = 400;
        throw error;
    }
    if (!normalizedName) {
        const error = new Error('Tên bộ đề không được để trống.');
        error.status = 400;
        throw error;
    }

    const normalizedQuestions = await assertUniqueExamQuestionsOnTest({
        category: normalizedCategory,
        type: normalizedType,
        questions: payload?.questions || [],
    });

    await ensureNoDuplicateExamNameOnTest({
        category: normalizedCategory,
        type: normalizedType,
        name: normalizedName,
    });

    const createdDoc = await ExamModel.create({
        name: normalizedName,
        category: normalizedCategory,
        type: normalizedType,
        time: normalizedTime,
        questions: normalizedQuestions.map((item) => ({
            order: item.order,
            questionId: item.questionId,
        })),
    });

    return createdDoc;
};

const stageUpdateExam = async ({ category = '', targetId, payload = {} }) => {
    const ExamModel = getStagingExamModel();
    const resolvedTestTargetId = await resolveExamTestTargetId({ targetId, category, payload });
    if (!resolvedTestTargetId) {
        const error = new Error('Không tìm thấy bộ đề trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }

    const beforeDoc = await ExamModel.findById(resolvedTestTargetId).lean();
    if (!beforeDoc) {
        const error = new Error('Không tìm thấy bộ đề trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }

    const nextType = normalizeExamType(payload?.type, normalizeExamType(beforeDoc?.type, 'multiple-choice'));
    const nextCategory = sanitizeId(category || payload?.category || beforeDoc?.category);
    const nextName = normalizeExamName(payload?.name || beforeDoc?.name);
    const nextTime = normalizeExamTime(payload?.time, beforeDoc?.time || 7200);
    const sourceQuestions = Object.prototype.hasOwnProperty.call(payload || {}, 'questions')
        ? (payload?.questions || [])
        : (beforeDoc?.questions || []);

    if (!nextCategory) {
        const error = new Error('Thiếu category khi cập nhật bộ đề trên server test.');
        error.status = 400;
        throw error;
    }
    if (!nextName) {
        const error = new Error('Tên bộ đề không được để trống.');
        error.status = 400;
        throw error;
    }

    const normalizedQuestions = await assertUniqueExamQuestionsOnTest({
        category: nextCategory,
        type: nextType,
        questions: sourceQuestions,
    });

    await ensureNoDuplicateExamNameOnTest({
        category: nextCategory,
        type: nextType,
        name: nextName,
        excludeId: resolvedTestTargetId,
    });

    const updatedDoc = await ExamModel.findByIdAndUpdate(
        resolvedTestTargetId,
        {
            $set: {
                name: nextName,
                category: nextCategory,
                type: nextType,
                time: nextTime,
                questions: normalizedQuestions.map((item) => ({
                    order: item.order,
                    questionId: item.questionId,
                })),
            },
        },
        { new: true }
    );

    if (!updatedDoc) {
        const error = new Error('Không tìm thấy bộ đề trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }

    return {
        testTargetId: resolvedTestTargetId,
        before: beforeDoc,
        after: updatedDoc,
    };
};

const stageDeleteExam = async ({ category = '', targetId, payload = {} }) => {
    const ExamModel = getStagingExamModel();
    const resolvedTestTargetId = await resolveExamTestTargetId({ targetId, category, payload });
    if (!resolvedTestTargetId) {
        const error = new Error('Không tìm thấy bộ đề trên server test để xóa.');
        error.status = 404;
        throw error;
    }

    const deletedDoc = await ExamModel.findByIdAndDelete(resolvedTestTargetId);
    if (!deletedDoc) {
        const error = new Error('Không tìm thấy bộ đề trên server test để xóa.');
        error.status = 404;
        throw error;
    }

    return {
        testTargetId: resolvedTestTargetId,
        before: deletedDoc,
    };
};

const findAnnouncementTestIdByTitle = async (title, excludeId = '') => {
    const normalizedTitle = normalizeAnnouncementTitle(title);
    if (!normalizedTitle) return '';

    const AnnouncementModel = getStagingAnnouncementModel();
    const query = { title: { $regex: createFlexibleRegex(normalizedTitle) } };
    const normalizedExcludeId = sanitizeId(excludeId);
    if (normalizedExcludeId) {
        query._id = { $ne: normalizedExcludeId };
    }

    const matchedDoc = await AnnouncementModel.findOne(query).sort({ updatedAt: -1 });
    return sanitizeId(matchedDoc?._id);
};

const ensureNoDuplicateAnnouncementTitleOnTest = async (title, excludeId = '') => {
    const duplicatedId = await findAnnouncementTestIdByTitle(title, excludeId);
    if (!duplicatedId) return;

    const error = new Error('Tiêu đề thông báo đã tồn tại trên server test.');
    error.status = 409;
    throw error;
};

const resolveAnnouncementTestTargetId = async ({ targetId, payload = null }) => {
    const normalizedTargetId = sanitizeId(targetId);
    if (!normalizedTargetId) {
        const error = new Error('Thieu targetId khi luu du lieu test cho announcement.');
        error.status = 400;
        throw error;
    }

    const AnnouncementModel = getStagingAnnouncementModel();
    const mappedTargetId = sanitizeId(await getMappedTestTargetId(CHANGE_MODULE.ANNOUNCEMENT, normalizedTargetId));
    if (mappedTargetId) {
        const hasMappedDoc = await AnnouncementModel.exists({ _id: mappedTargetId });
        if (hasMappedDoc) return mappedTargetId;
    }

    const hasDirectDoc = await AnnouncementModel.exists({ _id: normalizedTargetId });
    if (hasDirectDoc) {
        await upsertResolvedMap(CHANGE_MODULE.ANNOUNCEMENT, normalizedTargetId, normalizedTargetId);
        return normalizedTargetId;
    }

    const payloadTitle = normalizeAnnouncementTitle(payload?.title);
    if (payloadTitle) {
        const foundByPayload = await findAnnouncementTestIdByTitle(payloadTitle);
        if (foundByPayload) {
            await upsertResolvedMap(CHANGE_MODULE.ANNOUNCEMENT, normalizedTargetId, foundByPayload);
            return foundByPayload;
        }
    }

    const ProductionAnnouncementModel = getProductionAnnouncementModel();
    const productionDoc = await ProductionAnnouncementModel.findById(normalizedTargetId, 'title');
    if (productionDoc?.title) {
        const foundByProduction = await findAnnouncementTestIdByTitle(productionDoc.title);
        if (foundByProduction) {
            await upsertResolvedMap(CHANGE_MODULE.ANNOUNCEMENT, normalizedTargetId, foundByProduction);
            return foundByProduction;
        }
    }

    return '';
};

const stageCreateAnnouncement = async ({ payload }) => {
    const AnnouncementModel = getStagingAnnouncementModel();
    const normalizedTitle = sanitizeId(payload?.title).replace(/\s+/g, ' ').trim();
    if (!normalizedTitle) {
        const error = new Error('Tiêu đề thông báo không được để trống.');
        error.status = 400;
        throw error;
    }

    const normalizedTargetUrl = sanitizeId(payload?.targetUrl);
    if (!normalizedTargetUrl) {
        const error = new Error('Đường dẫn thông báo là bắt buộc.');
        error.status = 400;
        throw error;
    }

    await ensureNoDuplicateAnnouncementTitleOnTest(normalizedTitle);

    // Ưu tiên create mới luôn xếp cuối danh sách như logic hiện tại của module announcement.
    const lastItem = await AnnouncementModel.findOne().sort({ priority: -1 });
    const nextPriority = lastItem ? (lastItem.priority || 0) + 1 : 1;

    const createdDoc = await AnnouncementModel.create({
        title: normalizedTitle,
        targetUrl: normalizedTargetUrl,
        type: sanitizeId(payload?.type) || 'info',
        isActive: normalizeBoolean(payload?.isActive, false),
        priority: nextPriority,
        startDate: normalizeAnnouncementDate(payload?.startDate, new Date()),
        endDate: normalizeAnnouncementDate(payload?.endDate, null),
        autoStartExecutedAt: null,
        autoEndExecutedAt: null,
    });

    await normalizeAnnouncementPriorities(AnnouncementModel);
    const refreshedCreatedDoc = await AnnouncementModel.findById(createdDoc._id);
    return refreshedCreatedDoc || createdDoc;
};

const stageUpdateAnnouncement = async ({ targetId, payload }) => {
    const AnnouncementModel = getStagingAnnouncementModel();
    const resolvedTestTargetId = await resolveAnnouncementTestTargetId({ targetId, payload });
    if (!resolvedTestTargetId) {
        const error = new Error('Không tìm thấy thông báo trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }

    const beforeDoc = await AnnouncementModel.findById(resolvedTestTargetId).lean();
    if (!beforeDoc) {
        const error = new Error('Không tìm thấy thông báo trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }

    const updateData = {};
    if (Object.prototype.hasOwnProperty.call(payload || {}, 'title')) {
        const normalizedTitle = sanitizeId(payload?.title).replace(/\s+/g, ' ').trim();
        if (!normalizedTitle) {
            const error = new Error('Tiêu đề thông báo không được để trống.');
            error.status = 400;
            throw error;
        }
        await ensureNoDuplicateAnnouncementTitleOnTest(normalizedTitle, resolvedTestTargetId);
        updateData.title = normalizedTitle;
    }
    if (Object.prototype.hasOwnProperty.call(payload || {}, 'targetUrl')) {
        const normalizedTargetUrl = sanitizeId(payload?.targetUrl);
        if (!normalizedTargetUrl) {
            const error = new Error('Đường dẫn thông báo là bắt buộc.');
            error.status = 400;
            throw error;
        }
        updateData.targetUrl = normalizedTargetUrl;
    }
    if (Object.prototype.hasOwnProperty.call(payload || {}, 'type')) {
        updateData.type = sanitizeId(payload?.type) || beforeDoc.type || 'info';
    }
    if (Object.prototype.hasOwnProperty.call(payload || {}, 'isActive')) {
        updateData.isActive = normalizeBoolean(payload?.isActive, Boolean(beforeDoc.isActive));
    }
    if (Object.prototype.hasOwnProperty.call(payload || {}, 'priority')) {
        updateData.priority = Number(payload?.priority);
    }
    if (Object.prototype.hasOwnProperty.call(payload || {}, 'startDate')) {
        updateData.startDate = normalizeAnnouncementDate(payload?.startDate, beforeDoc.startDate || new Date());
    }
    if (Object.prototype.hasOwnProperty.call(payload || {}, 'endDate')) {
        updateData.endDate = normalizeAnnouncementDate(payload?.endDate, null);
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

    const updatedDoc = await AnnouncementModel.findByIdAndUpdate(resolvedTestTargetId, updateData, { new: true });
    if (!updatedDoc) {
        const error = new Error('Không tìm thấy thông báo trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }

    await normalizeAnnouncementPriorities(AnnouncementModel);
    const refreshedUpdatedDoc = await AnnouncementModel.findById(resolvedTestTargetId);

    return {
        testTargetId: resolvedTestTargetId,
        before: beforeDoc,
        after: refreshedUpdatedDoc || updatedDoc,
    };
};

const stageReorderAnnouncementPriorities = async ({ payload }) => {
    const AnnouncementModel = getStagingAnnouncementModel();
    const normalizedUpdates = normalizeAnnouncementPriorityUpdates(payload?.priorityUpdates || []);
    const ids = normalizedUpdates.map((item) => item.id);

    const existingDocs = await AnnouncementModel.find(
        { _id: { $in: ids } },
        '_id title priority updatedAt'
    ).lean();

    if (existingDocs.length !== ids.length) {
        const existingIdSet = new Set(existingDocs.map((item) => sanitizeId(item?._id)));
        const missingIds = ids.filter((id) => !existingIdSet.has(id));
        const error = new Error(`Không tìm thấy thông báo trên server test: ${missingIds.join(', ')}`);
        error.status = 404;
        throw error;
    }

    const updateById = new Map(normalizedUpdates.map((item) => [item.id, item.priority]));
    const beforeItems = existingDocs.map((item) => ({
        id: sanitizeId(item?._id),
        title: sanitizeId(item?.title),
        priority: Number(item?.priority) || 0,
        updatedAt: item?.updatedAt || null,
    }));
    const bulkOps = existingDocs
        .filter((item) => Number(item?.priority) !== Number(updateById.get(sanitizeId(item?._id))))
        .map((item) => ({
            updateOne: {
                filter: { _id: item._id },
                update: { $set: { priority: updateById.get(sanitizeId(item._id)) } },
            },
        }));

    if (bulkOps.length > 0) {
        await AnnouncementModel.bulkWrite(bulkOps, { ordered: false });
    }

    const normalizedResult = await normalizeAnnouncementPriorities(AnnouncementModel);

    const afterDocs = await AnnouncementModel.find(
        { _id: { $in: ids } },
        '_id title priority updatedAt'
    ).lean();
    const afterDocMap = new Map(afterDocs.map((item) => [sanitizeId(item?._id), item]));
    const afterItems = ids
        .map((id) => {
            const item = afterDocMap.get(id);
            if (!item) return null;
            return {
                id,
                title: sanitizeId(item?.title),
                priority: Number(item?.priority) || 0,
                updatedAt: item?.updatedAt || null,
            };
        })
        .filter(Boolean);

    return {
        testTargetId: '',
        before: {
            reorderItems: beforeItems,
            changedCount: bulkOps.length,
        },
        after: {
            reorderItems: afterItems,
            changedCount: normalizedResult.normalizedCount,
        },
        changedCount: normalizedResult.normalizedCount,
    };
};

const stageDeleteAnnouncement = async ({ targetId, payload = null }) => {
    const AnnouncementModel = getStagingAnnouncementModel();
    const resolvedTestTargetId = await resolveAnnouncementTestTargetId({ targetId, payload });
    if (!resolvedTestTargetId) {
        const error = new Error('Không tìm thấy thông báo trên server test để xóa.');
        error.status = 404;
        throw error;
    }

    const deletedDoc = await AnnouncementModel.findByIdAndDelete(resolvedTestTargetId);
    if (!deletedDoc) {
        const error = new Error('Không tìm thấy thông báo trên server test để xóa.');
        error.status = 404;
        throw error;
    }

    await normalizeAnnouncementPriorities(AnnouncementModel);

    return {
        testTargetId: resolvedTestTargetId,
        before: deletedDoc,
    };
};

const findBannerTestIdByTitle = async (title, excludeId = '') => {
    const normalizedTitle = normalizeBannerTitle(title);
    if (!normalizedTitle) return '';

    const BannerModel = getStagingBannerModel();
    const query = { title: { $regex: createFlexibleRegex(normalizedTitle) } };
    const normalizedExcludeId = sanitizeId(excludeId);
    if (normalizedExcludeId) {
        query._id = { $ne: normalizedExcludeId };
    }

    const matchedDoc = await BannerModel.findOne(query).sort({ updatedAt: -1 });
    return sanitizeId(matchedDoc?._id);
};

const ensureNoDuplicateBannerTitleOnTest = async (title, excludeId = '') => {
    const duplicatedId = await findBannerTestIdByTitle(title, excludeId);
    if (!duplicatedId) return;

    const error = new Error('Tiêu đề banner đã tồn tại trên server test.');
    error.status = 409;
    throw error;
};

const resolveBannerTestTargetId = async ({ targetId, payload = null }) => {
    const normalizedTargetId = sanitizeId(targetId);
    if (!normalizedTargetId) {
        const error = new Error('Thiếu targetId khi lưu dữ liệu test cho banner.');
        error.status = 400;
        throw error;
    }

    const BannerModel = getStagingBannerModel();
    const mappedTargetId = sanitizeId(await getMappedTestTargetId(CHANGE_MODULE.BANNER, normalizedTargetId));
    if (mappedTargetId) {
        const hasMappedDoc = await BannerModel.exists({ _id: mappedTargetId });
        if (hasMappedDoc) return mappedTargetId;
    }

    const hasDirectDoc = await BannerModel.exists({ _id: normalizedTargetId });
    if (hasDirectDoc) {
        await upsertResolvedMap(CHANGE_MODULE.BANNER, normalizedTargetId, normalizedTargetId);
        return normalizedTargetId;
    }

    const payloadTitle = normalizeBannerTitle(payload?.title);
    if (payloadTitle) {
        const foundByPayload = await findBannerTestIdByTitle(payloadTitle);
        if (foundByPayload) {
            await upsertResolvedMap(CHANGE_MODULE.BANNER, normalizedTargetId, foundByPayload);
            return foundByPayload;
        }
    }

    const ProductionBannerModel = getProductionBannerModel();
    const productionDoc = await ProductionBannerModel.findById(normalizedTargetId, 'title');
    if (productionDoc?.title) {
        const foundByProduction = await findBannerTestIdByTitle(productionDoc.title);
        if (foundByProduction) {
            await upsertResolvedMap(CHANGE_MODULE.BANNER, normalizedTargetId, foundByProduction);
            return foundByProduction;
        }
    }

    return '';
};

const stageCreateBanner = async ({ payload }) => {
    const BannerModel = getStagingBannerModel();
    const normalizedTitle = sanitizeId(payload?.title).replace(/\s+/g, ' ').trim();
    if (!normalizedTitle) {
        const error = new Error('Tiêu đề banner không được để trống.');
        error.status = 400;
        throw error;
    }

    const normalizedLinkUrl = sanitizeId(payload?.linkUrl).trim();
    if (!normalizedLinkUrl) {
        const error = new Error('Đường dẫn đích của banner là bắt buộc.');
        error.status = 400;
        throw error;
    }

    const normalizedImageUrl = sanitizeId(payload?.imageUrl).trim();
    if (!normalizedImageUrl) {
        const error = new Error('Banner cần có hình ảnh hợp lệ.');
        error.status = 400;
        throw error;
    }

    await ensureNoDuplicateBannerTitleOnTest(normalizedTitle);

    const startDate = normalizeAnnouncementDate(payload?.startDate, new Date());
    const endDate = normalizeAnnouncementDate(payload?.endDate, null);
    ensureDateRangeValid(startDate, endDate, 'banner');

    const lastItem = await BannerModel.findOne().sort({ priority: -1 });
    const nextPriority = lastItem ? (lastItem.priority || 0) + 1 : 1;
    const parsedPriority = Number.parseInt(payload?.priority, 10);
    const priority = Number.isInteger(parsedPriority) && parsedPriority > 0 ? parsedPriority : nextPriority;

    const createdDoc = await BannerModel.create({
        title: normalizedTitle,
        description: sanitizeId(payload?.description),
        imageUrl: normalizedImageUrl,
        linkUrl: normalizedLinkUrl,
        isActive: normalizeBoolean(payload?.isActive, true),
        priority,
        startDate,
        endDate,
        autoStartExecutedAt: null,
        autoEndExecutedAt: null,
    });

    return createdDoc;
};

const stageUpdateBanner = async ({ targetId, payload = {} }) => {
    const BannerModel = getStagingBannerModel();
    const resolvedTestTargetId = await resolveBannerTestTargetId({ targetId, payload });
    if (!resolvedTestTargetId) {
        const error = new Error('Không tìm thấy banner trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }

    const beforeDoc = await BannerModel.findById(resolvedTestTargetId).lean();
    if (!beforeDoc) {
        const error = new Error('Không tìm thấy banner trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }

    const updateData = {};
    if (Object.prototype.hasOwnProperty.call(payload, 'title')) {
        const normalizedTitle = sanitizeId(payload?.title).replace(/\s+/g, ' ').trim();
        if (!normalizedTitle) {
            const error = new Error('Tiêu đề banner không được để trống.');
            error.status = 400;
            throw error;
        }
        await ensureNoDuplicateBannerTitleOnTest(normalizedTitle, resolvedTestTargetId);
        updateData.title = normalizedTitle;
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'description')) {
        updateData.description = sanitizeId(payload?.description);
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'imageUrl')) {
        const normalizedImageUrl = sanitizeId(payload?.imageUrl).trim();
        if (!normalizedImageUrl) {
            const error = new Error('Banner cần có hình ảnh hợp lệ.');
            error.status = 400;
            throw error;
        }
        updateData.imageUrl = normalizedImageUrl;
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'linkUrl')) {
        const normalizedLinkUrl = sanitizeId(payload?.linkUrl).trim();
        if (!normalizedLinkUrl) {
            const error = new Error('Đường dẫn đích của banner là bắt buộc.');
            error.status = 400;
            throw error;
        }
        updateData.linkUrl = normalizedLinkUrl;
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'isActive')) {
        updateData.isActive = normalizeBoolean(payload?.isActive, Boolean(beforeDoc?.isActive));
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'priority')) {
        const parsedPriority = Number.parseInt(payload?.priority, 10);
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
        updateData.startDate = normalizeAnnouncementDate(payload?.startDate, beforeDoc?.startDate || new Date());
    }
    if (hasEndDate) {
        updateData.endDate = normalizeAnnouncementDate(payload?.endDate, null);
    }

    const nextStartDate = hasStartDate ? updateData.startDate : beforeDoc?.startDate;
    const nextEndDate = hasEndDate ? updateData.endDate : beforeDoc?.endDate;
    ensureDateRangeValid(nextStartDate, nextEndDate, 'banner');

    // Khi đổi mốc giờ, cần reset marker để cron tự động đánh giá lại theo lịch mới.
    if (hasStartDate && isDifferentDate(beforeDoc?.startDate, updateData.startDate)) {
        updateData.autoStartExecutedAt = null;
    }
    if (hasEndDate && isDifferentDate(beforeDoc?.endDate, updateData.endDate)) {
        updateData.autoEndExecutedAt = null;
    }

    const updatedDoc = await BannerModel.findByIdAndUpdate(resolvedTestTargetId, updateData, { new: true });
    if (!updatedDoc) {
        const error = new Error('Không tìm thấy banner trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }

    return {
        testTargetId: resolvedTestTargetId,
        before: beforeDoc,
        after: updatedDoc,
    };
};

const stageDeleteBanner = async ({ targetId, payload = null }) => {
    const BannerModel = getStagingBannerModel();
    const resolvedTestTargetId = await resolveBannerTestTargetId({ targetId, payload });
    if (!resolvedTestTargetId) {
        const error = new Error('Không tìm thấy banner trên server test để xóa.');
        error.status = 404;
        throw error;
    }

    const deletedDoc = await BannerModel.findByIdAndDelete(resolvedTestTargetId);
    if (!deletedDoc) {
        const error = new Error('Không tìm thấy banner trên server test để xóa.');
        error.status = 404;
        throw error;
    }

    return {
        testTargetId: resolvedTestTargetId,
        before: deletedDoc,
    };
};

const findVideoAdTestIdByTitle = async (title, excludeId = '') => {
    const normalizedTitle = normalizeVideoAdTitle(title);
    if (!normalizedTitle) return '';

    const VideoAdModel = getStagingVideoAdModel();
    const query = { title: { $regex: createFlexibleRegex(normalizedTitle) } };
    const normalizedExcludeId = sanitizeId(excludeId);
    if (normalizedExcludeId) {
        query._id = { $ne: normalizedExcludeId };
    }

    const matchedDoc = await VideoAdModel.findOne(query).sort({ updatedAt: -1 });
    return sanitizeId(matchedDoc?._id);
};

const ensureNoDuplicateVideoAdTitleOnTest = async (title, excludeId = '') => {
    const duplicatedId = await findVideoAdTestIdByTitle(title, excludeId);
    if (!duplicatedId) return;

    const error = new Error('Tiêu đề video ads đã tồn tại trên server test.');
    error.status = 409;
    throw error;
};

const resolveVideoAdTestTargetId = async ({ targetId, payload = null }) => {
    const normalizedTargetId = sanitizeId(targetId);
    if (!normalizedTargetId) {
        const error = new Error('Thiếu targetId khi lưu dữ liệu test cho video ads.');
        error.status = 400;
        throw error;
    }

    const VideoAdModel = getStagingVideoAdModel();
    const mappedTargetId = sanitizeId(await getMappedTestTargetId(CHANGE_MODULE.VIDEO_AD, normalizedTargetId));
    if (mappedTargetId) {
        const hasMappedDoc = await VideoAdModel.exists({ _id: mappedTargetId });
        if (hasMappedDoc) return mappedTargetId;
    }

    const hasDirectDoc = await VideoAdModel.exists({ _id: normalizedTargetId });
    if (hasDirectDoc) {
        await upsertResolvedMap(CHANGE_MODULE.VIDEO_AD, normalizedTargetId, normalizedTargetId);
        return normalizedTargetId;
    }

    const payloadTitle = normalizeVideoAdTitle(payload?.title);
    if (payloadTitle) {
        const foundByPayload = await findVideoAdTestIdByTitle(payloadTitle);
        if (foundByPayload) {
            await upsertResolvedMap(CHANGE_MODULE.VIDEO_AD, normalizedTargetId, foundByPayload);
            return foundByPayload;
        }
    }

    const ProductionVideoAdModel = getProductionVideoAdModel();
    const productionDoc = await ProductionVideoAdModel.findById(normalizedTargetId, 'title');
    if (productionDoc?.title) {
        const foundByProduction = await findVideoAdTestIdByTitle(productionDoc.title);
        if (foundByProduction) {
            await upsertResolvedMap(CHANGE_MODULE.VIDEO_AD, normalizedTargetId, foundByProduction);
            return foundByProduction;
        }
    }

    return '';
};

const stageCreateVideoAd = async ({ payload }) => {
    const VideoAdModel = getStagingVideoAdModel();
    const normalizedTitle = sanitizeId(payload?.title).replace(/\s+/g, ' ').trim();
    if (!normalizedTitle) {
        const error = new Error('Tiêu đề video ads không được để trống.');
        error.status = 400;
        throw error;
    }

    const normalizedLinkUrl = sanitizeId(payload?.linkUrl).trim();
    if (!normalizedLinkUrl) {
        const error = new Error('Đường dẫn đích của video ads là bắt buộc.');
        error.status = 400;
        throw error;
    }

    const normalizedVideoUrl = sanitizeId(payload?.videoUrl).trim();
    if (!normalizedVideoUrl) {
        const error = new Error('Video ads cần có video hợp lệ.');
        error.status = 400;
        throw error;
    }

    await ensureNoDuplicateVideoAdTitleOnTest(normalizedTitle);

    const startDate = normalizeAnnouncementDate(payload?.startDate, new Date());
    const endDate = normalizeAnnouncementDate(payload?.endDate, null);
    ensureDateRangeValid(startDate, endDate, 'video ads');

    const lastItem = await VideoAdModel.findOne().sort({ priority: -1 });
    const nextPriority = lastItem ? (lastItem.priority || 0) + 1 : 1;
    const parsedPriority = Number.parseInt(payload?.priority, 10);
    const priority = Number.isInteger(parsedPriority) && parsedPriority > 0 ? parsedPriority : nextPriority;

    const createdDoc = await VideoAdModel.create({
        title: normalizedTitle,
        description: sanitizeId(payload?.description),
        videoUrl: normalizedVideoUrl,
        linkUrl: normalizedLinkUrl,
        isActive: normalizeBoolean(payload?.isActive, true),
        priority,
        startDate,
        endDate,
        autoStartExecutedAt: null,
        autoEndExecutedAt: null,
    });

    return createdDoc;
};

const stageUpdateVideoAd = async ({ targetId, payload = {} }) => {
    const VideoAdModel = getStagingVideoAdModel();
    const resolvedTestTargetId = await resolveVideoAdTestTargetId({ targetId, payload });
    if (!resolvedTestTargetId) {
        const error = new Error('Không tìm thấy video ads trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }

    const beforeDoc = await VideoAdModel.findById(resolvedTestTargetId).lean();
    if (!beforeDoc) {
        const error = new Error('Không tìm thấy video ads trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }

    const updateData = {};
    if (Object.prototype.hasOwnProperty.call(payload, 'title')) {
        const normalizedTitle = sanitizeId(payload?.title).replace(/\s+/g, ' ').trim();
        if (!normalizedTitle) {
            const error = new Error('Tiêu đề video ads không được để trống.');
            error.status = 400;
            throw error;
        }
        await ensureNoDuplicateVideoAdTitleOnTest(normalizedTitle, resolvedTestTargetId);
        updateData.title = normalizedTitle;
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'description')) {
        updateData.description = sanitizeId(payload?.description);
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'videoUrl')) {
        const normalizedVideoUrl = sanitizeId(payload?.videoUrl).trim();
        if (!normalizedVideoUrl) {
            const error = new Error('Video ads cần có video hợp lệ.');
            error.status = 400;
            throw error;
        }
        updateData.videoUrl = normalizedVideoUrl;
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'linkUrl')) {
        const normalizedLinkUrl = sanitizeId(payload?.linkUrl).trim();
        if (!normalizedLinkUrl) {
            const error = new Error('Đường dẫn đích của video ads là bắt buộc.');
            error.status = 400;
            throw error;
        }
        updateData.linkUrl = normalizedLinkUrl;
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'isActive')) {
        updateData.isActive = normalizeBoolean(payload?.isActive, Boolean(beforeDoc?.isActive));
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'priority')) {
        const parsedPriority = Number.parseInt(payload?.priority, 10);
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
        updateData.startDate = normalizeAnnouncementDate(payload?.startDate, beforeDoc?.startDate || new Date());
    }
    if (hasEndDate) {
        updateData.endDate = normalizeAnnouncementDate(payload?.endDate, null);
    }

    const nextStartDate = hasStartDate ? updateData.startDate : beforeDoc?.startDate;
    const nextEndDate = hasEndDate ? updateData.endDate : beforeDoc?.endDate;
    ensureDateRangeValid(nextStartDate, nextEndDate, 'video ads');

    // Khi đổi mốc giờ, cần reset marker để cron tự động đánh giá lại theo lịch mới.
    if (hasStartDate && isDifferentDate(beforeDoc?.startDate, updateData.startDate)) {
        updateData.autoStartExecutedAt = null;
    }
    if (hasEndDate && isDifferentDate(beforeDoc?.endDate, updateData.endDate)) {
        updateData.autoEndExecutedAt = null;
    }

    const updatedDoc = await VideoAdModel.findByIdAndUpdate(resolvedTestTargetId, updateData, { new: true });
    if (!updatedDoc) {
        const error = new Error('Không tìm thấy video ads trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }

    return {
        testTargetId: resolvedTestTargetId,
        before: beforeDoc,
        after: updatedDoc,
    };
};

const stageDeleteVideoAd = async ({ targetId, payload = null }) => {
    const VideoAdModel = getStagingVideoAdModel();
    const resolvedTestTargetId = await resolveVideoAdTestTargetId({ targetId, payload });
    if (!resolvedTestTargetId) {
        const error = new Error('Không tìm thấy video ads trên server test để xóa.');
        error.status = 404;
        throw error;
    }

    const deletedDoc = await VideoAdModel.findByIdAndDelete(resolvedTestTargetId);
    if (!deletedDoc) {
        const error = new Error('Không tìm thấy video ads trên server test để xóa.');
        error.status = 404;
        throw error;
    }

    return {
        testTargetId: resolvedTestTargetId,
        before: deletedDoc,
    };
};

const stageCreateDictionary = async ({ payload }) => {
    const term = normalizeDictionaryTerm(payload?.term);
    const definition = normalizeDictionaryDefinition(payload?.definition);
    const autoAnnotateEnabled = Boolean(payload?.autoAnnotateEnabled);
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
    const DictionaryModel = getStagingDictionaryModel();
    const duplicated = await checkDuplicateDictionaryTerm(DictionaryModel, term);
    if (duplicated) {
        const error = new Error('Thuật ngữ đã tồn tại trong từ điển.');
        error.status = 409;
        throw error;
    }
    const createdDoc = await DictionaryModel.create({
        term,
        definition,
        autoAnnotateEnabled,
    });
    let autoAnnotationSync = null;
    if (autoAnnotateEnabled) {
        autoAnnotationSync = await syncDictionaryAutoAnnotationForQuestions({
            questionModel: getStagingQuestionModel(),
            dictionaryId: sanitizeId(createdDoc?._id),
            term,
            enabled: true,
        });
    }
    return {
        createdDoc,
        autoAnnotationSync,
    };
};
const stageUpdateDictionary = async ({ targetId, payload }) => {
    const DictionaryModel = getStagingDictionaryModel();
    const resolvedTestTargetId = await resolveDictionaryTestTargetId({ targetId, payload });
    if (!resolvedTestTargetId) {
        const error = new Error('Không tìm thấy mục từ trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }
    const beforeDoc = await DictionaryModel.findById(resolvedTestTargetId).lean();
    if (!beforeDoc) {
        const error = new Error('Không tìm thấy mục từ trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }
    const updateData = {};
    if (Object.prototype.hasOwnProperty.call(payload || {}, 'term')) {
        const term = normalizeDictionaryTerm(payload?.term);
        if (!term) {
            const error = new Error('Thuật ngữ không được để trống.');
            error.status = 400;
            throw error;
        }
        const duplicated = await checkDuplicateDictionaryTerm(DictionaryModel, term, resolvedTestTargetId);
        if (duplicated) {
            const error = new Error('Thuật ngữ đã tồn tại trong từ điển.');
            error.status = 409;
            throw error;
        }
        updateData.term = term;
    }
    if (Object.prototype.hasOwnProperty.call(payload || {}, 'definition')) {
        const definition = normalizeDictionaryDefinition(payload?.definition);
        if (!definition) {
            const error = new Error('Định nghĩa không được để trống.');
            error.status = 400;
            throw error;
        }
        updateData.definition = definition;
    }
    const hasAutoAnnotateFlag = Object.prototype.hasOwnProperty.call(payload || {}, 'autoAnnotateEnabled');
    if (hasAutoAnnotateFlag) {
        updateData.autoAnnotateEnabled = Boolean(payload?.autoAnnotateEnabled);
    }
    const updatedDoc = await DictionaryModel.findByIdAndUpdate(resolvedTestTargetId, updateData, { new: true });
    if (!updatedDoc) {
        const error = new Error('Không tìm thấy mục từ trên server test để cập nhật.');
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
            questionModel: getStagingQuestionModel(),
            dictionaryId: resolvedTestTargetId,
            term: afterTerm,
            enabled: afterAutoAnnotateEnabled,
        });
    }
    return {
        testTargetId: resolvedTestTargetId,
        before: beforeDoc,
        after: updatedDoc,
        autoAnnotationSync,
    };
};
const stageBulkUpdateDictionaryAutoAnnotate = async ({ payload = {} }) => {
    const parsedPayload = parseDictionaryBulkAutoAnnotatePayload(payload);
    if (!parsedPayload) {
        const error = new Error('Payload bật/tắt tự động chú thích hàng loạt không hợp lệ.');
        error.status = 400;
        throw error;
    }

    if (!parsedPayload.dictionaryIds.length) {
        const error = new Error('Danh sách thuật ngữ cần cập nhật đang trống.');
        error.status = 400;
        throw error;
    }

    const DictionaryModel = getStagingDictionaryModel();
    const QuestionModel = getStagingQuestionModel();
    const resolvedTestTargetIds = Array.from(new Set(
        (await Promise.all(
            parsedPayload.dictionaryIds.map((sourceDictionaryId) => (
                resolveDictionaryTestTargetId({
                    targetId: sourceDictionaryId,
                    payload: null,
                })
            ))
        ))
            .map((item) => sanitizeId(item))
            .filter(Boolean)
    ));

    if (!resolvedTestTargetIds.length) {
        const error = new Error('Không tìm thấy thuật ngữ nào trên server test để cập nhật.');
        error.status = 404;
        throw error;
    }

    const beforeDocs = await DictionaryModel.find(
        { _id: { $in: resolvedTestTargetIds } },
        '_id term autoAnnotateEnabled updatedAt'
    ).lean();

    const changedDocs = beforeDocs.filter(
        (item) => Boolean(item?.autoAnnotateEnabled) !== parsedPayload.enabled
    );
    if (!changedDocs.length) {
        const error = new Error('Không có thuật ngữ nào cần thay đổi trạng thái tự động chú thích.');
        error.status = 409;
        throw error;
    }

    const changedIds = changedDocs.map((item) => sanitizeId(item?._id)).filter(Boolean);
    await DictionaryModel.updateMany(
        { _id: { $in: changedIds } },
        { $set: { autoAnnotateEnabled: parsedPayload.enabled, updatedAt: new Date() } }
    );

    const afterDocs = await DictionaryModel.find(
        { _id: { $in: changedIds } },
        '_id term autoAnnotateEnabled updatedAt'
    ).lean();

    const autoAnnotationSync = await syncBulkDictionaryAutoAnnotationForQuestions({
        questionModel: QuestionModel,
        dictionaries: afterDocs.map((item) => ({
            dictionaryId: sanitizeId(item?._id),
            term: item?.term || '',
            enabled: Boolean(item?.autoAnnotateEnabled),
        })),
    });

    return {
        action: DICTIONARY_BULK_AUTO_ANNOTATE_ACTION,
        enabled: parsedPayload.enabled,
        totalTargets: parsedPayload.totalTargets || parsedPayload.dictionaryIds.length,
        resolvedTargets: resolvedTestTargetIds.length,
        changedCount: changedIds.length,
        skippedCount: Math.max(0, resolvedTestTargetIds.length - changedIds.length),
        sourceDictionaryIds: parsedPayload.dictionaryIds,
        changedDictionaryIds: changedIds,
        beforeItems: changedDocs.map((item) => mapDictionaryAutoAnnotateSnapshotItem(item)).filter(Boolean),
        afterItems: afterDocs.map((item) => mapDictionaryAutoAnnotateSnapshotItem(item)).filter(Boolean),
        autoAnnotationSync,
    };
};
const stageDeleteDictionary = async ({ targetId }) => {
    const DictionaryModel = getStagingDictionaryModel();
    const QuestionModel = getStagingQuestionModel();
    const EssayModel = getStagingEssayModel();
    const resolvedTestTargetId = await resolveDictionaryTestTargetId({ targetId });
    if (!resolvedTestTargetId) {
        const error = new Error('Không tìm thấy mục từ trên server test để xóa.');
        error.status = 404;
        throw error;
    }

    const deletedDoc = await DictionaryModel.findByIdAndDelete(resolvedTestTargetId);
    if (!deletedDoc) {
        const error = new Error('Không tìm thấy mục từ trên server test để xóa.');
        error.status = 404;
        throw error;
    }

    const linkedAnnotationCleanup = await cleanupDictionaryReferencesByModels({
        questionModel: QuestionModel,
        essayModel: EssayModel,
        dictionaryId: resolvedTestTargetId,
    });

    return {
        testTargetId: resolvedTestTargetId,
        before: deletedDoc,
        linkedAnnotationCleanup,
    };
};

export const stageChangeOnTestBeforeApproval = async ({
    module,
    operation,
    category = '',
    topicId = '',
    targetId = '',
    payload = null,
    requester = null,
    stageOptions = null,
}) => {
    if (module === CHANGE_MODULE.QUESTION) {
        if (operation === CHANGE_OPERATION.CREATE) {
            const stagedResult = await stageCreateQuestion({ category, payload: payload || {}, requester });
            return {
                staged: true,
                resolvedOperation: sanitizeId(stagedResult?.resolvedOperation) || CHANGE_OPERATION.CREATE,
                testTargetId: sanitizeId(stagedResult?.testTargetId),
                preview: {
                    before: mapQuestionDoc(stagedResult?.before),
                    after: mapQuestionDoc(stagedResult?.after),
                },
            };
        }
        if (operation === CHANGE_OPERATION.UPDATE) {
            // Với import đã qua preview, có thể bỏ check trùng lần 2 để giữ kết quả confirm nhất quán.
            const skipDuplicateValidation = Boolean(
                stageOptions?.question?.skipDuplicateValidation || stageOptions?.skipDuplicateValidation
            );
            const stagedDoc = await stageUpdateQuestion({
                category,
                targetId,
                payload: payload || {},
                requester,
                options: { skipDuplicateValidation },
            });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedDoc?.testTargetId),
                preview: {
                    before: mapQuestionDoc(stagedDoc?.before),
                    after: mapQuestionDoc(stagedDoc?.after),
                },
            };
        }
        if (operation === CHANGE_OPERATION.DELETE) {
            const stagedResult = await stageDeleteQuestion({ targetId });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedResult?.testTargetId),
                preview: {
                    before: mapQuestionDoc(stagedResult?.before),
                    after: null,
                },
            };
        }
    }

    if (module === CHANGE_MODULE.ESSAY) {
        if (operation === CHANGE_OPERATION.CREATE) {
            const stagedDoc = await stageCreateEssay({ payload: payload || {}, requester });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedDoc?.id),
                preview: {
                    before: null,
                    after: mapEssayDoc(stagedDoc),
                },
            };
        }
        if (operation === CHANGE_OPERATION.UPDATE) {
            const stagedDoc = await stageUpdateEssay({ targetId, payload: payload || {}, requester });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedDoc?.testTargetId),
                preview: {
                    before: mapEssayDoc(stagedDoc?.before),
                    after: mapEssayDoc(stagedDoc?.after),
                },
            };
        }
        if (operation === CHANGE_OPERATION.DELETE) {
            const stagedResult = await stageDeleteEssay({ targetId });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedResult?.testTargetId),
                preview: {
                    before: mapEssayDoc(stagedResult?.before),
                    after: null,
                },
            };
        }
    }

    if (module === CHANGE_MODULE.TOPIC) {
        if (operation === CHANGE_OPERATION.CREATE) {
            const stagedDoc = await stageCreateTopic({ category, payload: payload || {} });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedDoc?.id),
                preview: {
                    before: null,
                    after: mapTopicDoc(stagedDoc),
                },
            };
        }
        if (operation === CHANGE_OPERATION.UPDATE) {
            const stagedDoc = await stageUpdateTopic({
                category,
                targetId,
                payload: payload || {},
            });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedDoc?.testTargetId),
                preview: {
                    before: mapTopicDoc(stagedDoc?.before),
                    after: mapTopicDoc(stagedDoc?.after),
                },
            };
        }
        if (operation === CHANGE_OPERATION.DELETE) {
            const stagedResult = await stageDeleteTopic({ targetId });
            const topicBefore = mapTopicDoc(stagedResult?.before);
            return {
                staged: true,
                testTargetId: sanitizeId(stagedResult?.testTargetId),
                preview: {
                    // Lưu kèm bài học đã xóa để rollback toàn vẹn khi reject request xóa chủ đề.
                    before: {
                        ...(topicBefore || {}),
                        deletedLessons: Array.isArray(stagedResult?.deletedLessons)
                            ? stagedResult.deletedLessons.map((lesson) => mapLessonDoc(lesson)).filter(Boolean)
                            : [],
                    },
                    after: null,
                },
            };
        }
    }

    if (module === CHANGE_MODULE.LESSON) {
        if (operation === CHANGE_OPERATION.CREATE) {
            const stagedDoc = await stageCreateLesson({
                category,
                topicId,
                payload: payload || {},
            });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedDoc?.id),
                preview: {
                    before: null,
                    after: mapLessonDoc(stagedDoc),
                },
            };
        }
        if (operation === CHANGE_OPERATION.UPDATE) {
            const stagedDoc = await stageUpdateLesson({
                category,
                topicId,
                targetId,
                payload: payload || {},
            });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedDoc?.testTargetId),
                preview: {
                    before: mapLessonDoc(stagedDoc?.before),
                    after: mapLessonDoc(stagedDoc?.after),
                },
            };
        }
        if (operation === CHANGE_OPERATION.DELETE) {
            const stagedResult = await stageDeleteLesson({
                topicId,
                targetId,
                payload: payload || {},
            });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedResult?.testTargetId),
                preview: {
                    before: mapLessonDoc(stagedResult?.before),
                    after: null,
                },
            };
        }
    }

    if (module === CHANGE_MODULE.EXAM) {
        if (operation === CHANGE_OPERATION.CREATE) {
            const stagedDoc = await stageCreateExam({
                category,
                payload: payload || {},
            });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedDoc?.id || stagedDoc?._id),
                preview: {
                    before: null,
                    after: mapExamDoc(stagedDoc),
                },
            };
        }
        if (operation === CHANGE_OPERATION.UPDATE) {
            const stagedDoc = await stageUpdateExam({
                category,
                targetId,
                payload: payload || {},
            });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedDoc?.testTargetId),
                preview: {
                    before: mapExamDoc(stagedDoc?.before),
                    after: mapExamDoc(stagedDoc?.after),
                },
            };
        }
        if (operation === CHANGE_OPERATION.DELETE) {
            const stagedResult = await stageDeleteExam({
                category,
                targetId,
                payload: payload || {},
            });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedResult?.testTargetId),
                preview: {
                    before: mapExamDoc(stagedResult?.before),
                    after: null,
                },
            };
        }
    }

    if (module === CHANGE_MODULE.ANNOUNCEMENT) {
        if (operation === CHANGE_OPERATION.CREATE) {
            const stagedDoc = await stageCreateAnnouncement({ payload: payload || {} });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedDoc?.id),
                preview: {
                    before: null,
                    after: mapAnnouncementDoc(stagedDoc),
                },
            };
        }
        if (operation === CHANGE_OPERATION.UPDATE) {
            const hasPriorityReorderPayload = Array.isArray(payload?.priorityUpdates);
            if (hasPriorityReorderPayload) {
                const stagedReorder = await stageReorderAnnouncementPriorities({
                    payload: payload || {},
                });
                return {
                    staged: true,
                    testTargetId: '',
                    preview: {
                        before: stagedReorder?.before || null,
                        after: stagedReorder?.after || null,
                        changedFields: ['priority', 'reorderItems'],
                    },
                };
            }

            const stagedDoc = await stageUpdateAnnouncement({
                targetId,
                payload: payload || {},
            });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedDoc?.testTargetId),
                preview: {
                    before: mapAnnouncementDoc(stagedDoc?.before),
                    after: mapAnnouncementDoc(stagedDoc?.after),
                },
            };
        }
        if (operation === CHANGE_OPERATION.DELETE) {
            const stagedResult = await stageDeleteAnnouncement({
                targetId,
                payload: payload || {},
            });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedResult?.testTargetId),
                preview: {
                    before: mapAnnouncementDoc(stagedResult?.before),
                    after: null,
                },
            };
        }
    }

    if (module === CHANGE_MODULE.BANNER) {
        if (operation === CHANGE_OPERATION.CREATE) {
            const stagedDoc = await stageCreateBanner({ payload: payload || {} });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedDoc?.id || stagedDoc?._id),
                preview: {
                    before: null,
                    after: mapBannerDoc(stagedDoc),
                },
            };
        }
        if (operation === CHANGE_OPERATION.UPDATE) {
            const stagedDoc = await stageUpdateBanner({
                targetId,
                payload: payload || {},
            });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedDoc?.testTargetId),
                preview: {
                    before: mapBannerDoc(stagedDoc?.before),
                    after: mapBannerDoc(stagedDoc?.after),
                },
            };
        }
        if (operation === CHANGE_OPERATION.DELETE) {
            const stagedResult = await stageDeleteBanner({
                targetId,
                payload: payload || {},
            });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedResult?.testTargetId),
                preview: {
                    before: mapBannerDoc(stagedResult?.before),
                    after: null,
                },
            };
        }
    }

    if (module === CHANGE_MODULE.VIDEO_AD) {
        if (operation === CHANGE_OPERATION.CREATE) {
            const stagedDoc = await stageCreateVideoAd({ payload: payload || {} });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedDoc?.id || stagedDoc?._id),
                preview: {
                    before: null,
                    after: mapVideoAdDoc(stagedDoc),
                },
            };
        }
        if (operation === CHANGE_OPERATION.UPDATE) {
            const stagedDoc = await stageUpdateVideoAd({
                targetId,
                payload: payload || {},
            });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedDoc?.testTargetId),
                preview: {
                    before: mapVideoAdDoc(stagedDoc?.before),
                    after: mapVideoAdDoc(stagedDoc?.after),
                },
            };
        }
        if (operation === CHANGE_OPERATION.DELETE) {
            const stagedResult = await stageDeleteVideoAd({
                targetId,
                payload: payload || {},
            });
            return {
                staged: true,
                testTargetId: sanitizeId(stagedResult?.testTargetId),
                preview: {
                    before: mapVideoAdDoc(stagedResult?.before),
                    after: null,
                },
            };
        }
    }

    if (module === CHANGE_MODULE.DICTIONARY) {
        if (operation === CHANGE_OPERATION.CREATE) {
            const stagedResult = await stageCreateDictionary({ payload: payload || {} });
            const mappedDoc = mapDictionaryDoc(stagedResult?.createdDoc);
            return {
                staged: true,
                testTargetId: sanitizeId(stagedResult?.createdDoc?.id),
                stagedData: {
                    ...mappedDoc,
                    autoAnnotationSync: stagedResult?.autoAnnotationSync || null,
                },
                preview: {
                    before: null,
                    after: mappedDoc,
                },
            };
        }
        if (operation === CHANGE_OPERATION.UPDATE) {
            const bulkPayload = parseDictionaryBulkAutoAnnotatePayload(payload || {});
            if (bulkPayload) {
                const stagedResult = await stageBulkUpdateDictionaryAutoAnnotate({
                    payload: payload || {},
                });
                return {
                    staged: true,
                    testTargetId: '',
                    stagedData: {
                        action: stagedResult.action,
                        enabled: stagedResult.enabled,
                        totalTargets: stagedResult.totalTargets,
                        resolvedTargets: stagedResult.resolvedTargets,
                        changedCount: stagedResult.changedCount,
                        skippedCount: stagedResult.skippedCount,
                        autoAnnotationSync: stagedResult.autoAnnotationSync || null,
                    },
                    preview: {
                        before: {
                            action: stagedResult.action,
                            enabled: stagedResult.enabled,
                            totalTargets: stagedResult.totalTargets,
                            resolvedTargets: stagedResult.resolvedTargets,
                            changedCount: stagedResult.changedCount,
                            skippedCount: stagedResult.skippedCount,
                            sourceDictionaryIds: stagedResult.sourceDictionaryIds,
                            changedDictionaryIds: stagedResult.changedDictionaryIds,
                            items: stagedResult.beforeItems,
                        },
                        after: {
                            action: stagedResult.action,
                            enabled: stagedResult.enabled,
                            totalTargets: stagedResult.totalTargets,
                            resolvedTargets: stagedResult.resolvedTargets,
                            changedCount: stagedResult.changedCount,
                            skippedCount: stagedResult.skippedCount,
                            sourceDictionaryIds: stagedResult.sourceDictionaryIds,
                            changedDictionaryIds: stagedResult.changedDictionaryIds,
                            items: stagedResult.afterItems,
                        },
                    },
                };
            }

            const stagedDoc = await stageUpdateDictionary({ targetId, payload: payload || {} });
            const mappedAfterDoc = mapDictionaryDoc(stagedDoc?.after);
            return {
                staged: true,
                testTargetId: sanitizeId(stagedDoc?.testTargetId),
                stagedData: {
                    ...mappedAfterDoc,
                    autoAnnotationSync: stagedDoc?.autoAnnotationSync || null,
                },
                preview: {
                    before: mapDictionaryDoc(stagedDoc?.before),
                    after: mappedAfterDoc,
                },
            };
        }
        if (operation === CHANGE_OPERATION.DELETE) {
            const stagedResult = await stageDeleteDictionary({ targetId });
            const mappedBeforeDoc = mapDictionaryDoc(stagedResult?.before);
            return {
                staged: true,
                testTargetId: sanitizeId(stagedResult?.testTargetId),
                stagedData: {
                    linkedAnnotationCleanup: stagedResult?.linkedAnnotationCleanup || null,
                },
                preview: {
                    before: mappedBeforeDoc
                        ? {
                            ...mappedBeforeDoc,
                            linkedAnnotationCleanup: stagedResult?.linkedAnnotationCleanup || null,
                        }
                        : null,
                    after: null,
                },
            };
        }
    }

    return null;
};

export default {
    stageChangeOnTestBeforeApproval,
};

