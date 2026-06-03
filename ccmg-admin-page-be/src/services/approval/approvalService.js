import mongoose from 'mongoose';
import { randomUUID } from 'crypto';
import { isModuleApprovalEnabled } from './approvalConfig.js';
import { stageChangeOnTestBeforeApproval } from './approvalStagingService.js';
import {
    getMappedProductionTargetId,
    upsertChangeTargetMap,
    removeChangeTargetMap,
} from './core/changeTargetMapService.js';
import { cleanupDictionaryReferencesByModels } from '../dictionary/dictionaryAnnotationCleanupService.js';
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
    getProductionExamHistoryModel,
} from '../production/productionModelService.js';
import {
    getStagingAnnouncementModel,
    getStagingBannerModel,
    getStagingDictionaryModel,
    getStagingEssayModel,
    getStagingExamModel,
    getStagingLessonModel,
    getStagingQuestionModel,
    getStagingTopicModel,
    getStagingVideoAdModel,
} from './core/stagingModelService.js';
import {
    DICTIONARY_BULK_AUTO_ANNOTATE_ACTION,
    createFlexibleRegex,
    ensureDateRangeValid,
    isDifferentDate,
    normalizeAnnouncementDate,
    normalizeBannerTitle,
    normalizeBoolean,
    normalizeDictionaryDefinition,
    normalizeDictionaryTerm,
    normalizeExamName,
    normalizeEssayPayloadForSave,
    normalizeExamQuestions,
    normalizeExamTime,
    normalizeExamType,
    normalizeIdList,
    normalizeLessonName,
    normalizeAnnouncementOrderUpdatesLoose,
    parseDictionaryBulkAutoAnnotatePayload,
    parseLessonOrder,
    normalizeQuestionPayloadForSave,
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
    sanitizeId,
    sanitizePayloadObject,
    sanitizeText,
    sanitizeMultipleChoiceOptionsForCompare,
    normalizeTopicName,
    normalizeVideoAdTitle,
} from './core/sharedService.js';
import {
    buildListFilter,
    getModuleLabel,
    getQuestionCategory,
    parseListQuery,
} from './core/queryHelperService.js';
import {
    buildRequestSummary,
    buildTargetLabel,
    normalizePreview,
} from './core/presentationService.js';
import { createApprovalApplyAnnouncementDuplicateService } from './apply/announcement/applyAnnouncementDuplicateService.js';
import { createApprovalApplyBannerDuplicateService } from './apply/banner/applyBannerDuplicateService.js';
import { createApprovalApplyVideoAdsDuplicateService } from './apply/videoAds/applyVideoAdsDuplicateService.js';
import { createApprovalApplyDictionaryService } from './apply/dictionary/applyDictionaryService.js';
import { createApprovalApplyExamService } from './apply/exam/applyExamService.js';
import { createApprovalApplyAnnouncementService } from './apply/announcement/applyAnnouncementService.js';
import { createApprovalApplyBannerService } from './apply/banner/applyBannerService.js';
import { createApprovalApplyVideoAdsService } from './apply/videoAds/applyVideoAdsService.js';
import { createApprovalApplyTopicService } from './apply/topic/applyTopicService.js';
import { createApprovalApplyLessonService } from './apply/lesson/applyLessonService.js';
import { createApprovalApplyQuestionService } from './apply/question/applyQuestionService.js';
import { createApprovalApplyEssayService } from './apply/essay/applyEssayService.js';
import { createApprovalApplyTopicLessonResolverService } from './apply/topic/applyTopicLessonResolverService.js';
import { createApprovalApplyExamResolverService } from './apply/exam/applyExamResolverService.js';
import { createApprovalRollbackExecutionService } from './rollback/rollbackExecutionService.js';
import { createApprovalRequestReviewService } from './request/requestReviewService.js';
import { createApprovalRequestTargetResolverService } from './request/requestTargetResolverService.js';
import { createApprovalRequestCrudService } from './request/requestCrudService.js';
import {
    buildRollbackAnnouncementUpdateData,
    buildRollbackBannerUpdateData,
    buildRollbackDictionaryUpdateData,
    buildRollbackEssayUpdateData,
    buildRollbackExamUpdateData,
    buildRollbackLessonUpdateData,
    buildRollbackQuestionUpdateData,
    buildRollbackTopicUpdateData,
    buildRollbackVideoAdUpdateData,
    ensureRollbackSnapshot,
    parseSnapshotDate,
} from './rollback/rollbackBuilderService.js';
import {
    normalizeHtmlContent,
    normalizeQuestionContent,
} from '../../utils/textSanitizer.js';
import { buildStoredEssayPayloadWithMarkup, buildStoredQuestionPayloadWithMarkup } from '../../utils/questionAnnotationStorage.js';
import { mergeMissingQuestionAudioKeys } from '../../utils/questionAudioPayload.js';
import { decodeTextWithAnnotationMarkup } from '../../utils/annotationMarkup.js';
import { deleteS3ObjectByKey, listS3ObjectKeysByPrefix, extractS3KeyFromUrl } from '../storage/s3StorageService.js';
import {
    buildMultipleChoiceContentKey,
    buildMultipleChoiceOptionState,
    pickBestCompatibleOptionCandidate,
} from '../../utils/multipleChoiceDuplicate.js';
import {
    syncDictionaryAutoAnnotationForQuestions,
    syncBulkDictionaryAutoAnnotationForQuestions,
} from '../dictionary/dictionaryAutoAnnotationService.js';
import { normalizeAnnouncementOrders } from '../announcement/announcementOrderService.js';
import {
    getChangeRequestModel,
    CHANGE_MODULE,
    CHANGE_OPERATION,
    CHANGE_BATCH_TYPE,
    CHANGE_STATUS,
} from '../../models/ChangeRequest.js';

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

const normalizeDictionaryIdList = (dictionaryIds = []) => normalizeIdList(dictionaryIds, sanitizeId);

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
const normalizeAnnouncementOrderUpdates = (updates = []) =>
    normalizeAnnouncementOrderUpdatesLoose(updates);

const toObjectIdIfValid = (value) => {
    const normalizedValue = sanitizeId(value);
    if (!normalizedValue || !mongoose.Types.ObjectId.isValid(normalizedValue)) return null;
    return new mongoose.Types.ObjectId(normalizedValue);
};

const getRequestTestTargetId = (requestDoc) =>
    sanitizeId(requestDoc?.staging?.testTargetId || requestDoc?.targetId);

const {
    existsById,
    getRequestDependencyState,
    ensureNoBlockingPreviousRequests,
    resolveProductionTargetIdForApply,
} = createApprovalRequestTargetResolverService({
    CHANGE_MODULE,
    CHANGE_OPERATION,
    CHANGE_STATUS,
    getChangeRequestModel,
    getMappedProductionTargetId,
    upsertChangeTargetMap,
    getRequestTestTargetId,
    getModuleLabel,
    sanitizeId,
    sanitizePayloadObject,
    createFlexibleRegex,
    normalizeBannerTitle,
    normalizeVideoAdTitle,
    getProductionQuestionModel,
    getProductionEssayModel,
    getProductionExamModel,
    getProductionDictionaryModel,
    getProductionTopicModel,
    getProductionLessonModel,
    getProductionAnnouncementModel,
    getProductionBannerModel,
    getProductionVideoAdModel,
    toObjectIdIfValid,
});

const {
    mapChangeRequest,
    createChangeRequest,
    listChangeRequests,
    getChangeRequestByRequestId,
    getChangeRequestDetailByRequestId,
} = createApprovalRequestCrudService({
    CHANGE_MODULE,
    CHANGE_OPERATION,
    CHANGE_BATCH_TYPE,
    CHANGE_STATUS,
    randomUUID,
    sanitizeId,
    sanitizeRequester,
    normalizePreview,
    buildTargetLabel,
    buildRequestSummary,
    stageChangeOnTestBeforeApproval,
    getChangeRequestModel,
    parseListQuery,
    buildListFilter,
    getRequestDependencyState,
});

const normalizeComparableContent = (value) => normalizeQuestionContent(value).toLowerCase();
const DUPLICATE_ACTION = Object.freeze({
    CREATE: 'create',
    UPDATE: 'update',
    EXACT: 'exact',
});

const checkDuplicateQuestionOnProduction = async (
    model,
    category,
    content,
    options,
    excludeId = '',
    runtimeOptions = {}
) => {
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
    // Tùy chọn bỏ qua câu hỏi inactive khi so trùng cho luồng tạo/chỉnh sửa/import câu hỏi.
    if (runtimeOptions?.ignoreInactiveStatus) {
        query.status = { $ne: 'inactive' };
    }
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

const {
    checkDuplicateAnnouncementTitleOnProduction,
} = createApprovalApplyAnnouncementDuplicateService({
    sanitizeId,
    normalizeQuestionContent,
    createFlexibleRegex,
});
const {
    checkDuplicateBannerTitleOnProduction,
} = createApprovalApplyBannerDuplicateService({
    sanitizeId,
    normalizeBannerTitle,
    createFlexibleRegex,
});
const {
    checkDuplicateVideoAdTitleOnProduction,
} = createApprovalApplyVideoAdsDuplicateService({
    sanitizeId,
    normalizeVideoAdTitle,
    createFlexibleRegex,
});

const {
    checkDuplicateTopicNameOnProduction,
    findProductionTopicIdByTestTopicId,
    checkDuplicateLessonNameOnProduction,
    checkDuplicateLessonOrderOnProduction,
} = createApprovalApplyTopicLessonResolverService({
    CHANGE_MODULE,
    CHANGE_OPERATION,
    CHANGE_STATUS,
    sanitizeId,
    normalizeTopicName,
    createFlexibleRegex,
    getProductionTopicModel,
    existsById,
    getMappedProductionTargetId,
    getStagingTopicModel,
    toObjectIdIfValid,
    upsertChangeTargetMap,
    getChangeRequestModel,
    normalizeLessonName,
    parseLessonOrder,
});

const {
    checkDuplicateExamNameOnProduction,
    mapExamQuestionsToProduction,
} = createApprovalApplyExamResolverService({
    CHANGE_MODULE,
    CHANGE_OPERATION,
    CHANGE_STATUS,
    sanitizeId,
    createFlexibleRegex,
    normalizeExamType,
    normalizeExamName,
    getStagingEssayModel,
    getProductionEssayModel,
    decodeTextWithAnnotationMarkup,
    normalizeComparableContent,
    getStagingQuestionModel,
    getProductionQuestionModel,
    checkDuplicateQuestionOnProduction,
    DUPLICATE_ACTION,
    normalizeExamQuestions,
    getMappedProductionTargetId,
    getChangeRequestModel,
    toObjectIdIfValid,
});

// Gom dependency dùng chung để tránh lặp cấu hình giữa question và essay.
const approvalApplyQuestionEssayDeps = {
    CHANGE_OPERATION,
    getProductionQuestionModel,
    getProductionExamModel,
    getProductionExamHistoryModel,
    getProductionEssayModel,
    getQuestionCategory,
    normalizeQuestionPayloadForSave,
    sanitizePayloadObject,
    buildStoredQuestionPayloadWithMarkup,
    getRequestTestTargetId,
    checkDuplicateQuestionOnProduction,
    DUPLICATE_ACTION,
    toObjectIdIfValid,
    sanitizeId,
    resolveProductionTargetIdForApply,
    QUESTION_BULK_UPDATE_TOPIC_ACTION,
    QUESTION_BULK_UPDATE_STATUS_ACTION,
    QUESTION_BULK_DELETE_ACTION,
    QUESTION_SYNC_EXAM_HISTORY_ACTION,
    parseQuestionBulkUpdateTopicPayload,
    parseQuestionBulkUpdateStatusPayload,
    parseQuestionBulkDeletePayload,
    parseQuestionSyncExamHistoryPayload,
    normalizeQuestionContent,
    decodeTextWithAnnotationMarkup,
    deleteS3ObjectByKey,
    listS3ObjectKeysByPrefix,
    extractS3KeyFromUrl,
    mergeMissingQuestionAudioKeys,
    normalizeEssayPayloadForSave,
    buildStoredEssayPayloadWithMarkup,
};
const { applyQuestionChange } = createApprovalApplyQuestionService(approvalApplyQuestionEssayDeps);
const { applyEssayChange } = createApprovalApplyEssayService(approvalApplyQuestionEssayDeps);

const { applyDictionaryChange } = createApprovalApplyDictionaryService({
    CHANGE_OPERATION,
    CHANGE_MODULE,
    DICTIONARY_BULK_AUTO_ANNOTATE_ACTION,
    getProductionDictionaryModel,
    getProductionQuestionModel,
    getProductionEssayModel,
    sanitizePayloadObject,
    getRequestTestTargetId,
    normalizeDictionaryTerm,
    normalizeDictionaryDefinition,
    toObjectIdIfValid,
    sanitizeId,
    checkDuplicateDictionaryTerm,
    syncDictionaryAutoAnnotationForQuestions,
    parseDictionaryBulkAutoAnnotatePayload,
    normalizeDictionaryIdList,
    getMappedProductionTargetId,
    parseDictionaryBulkSnapshotItems,
    syncBulkDictionaryAutoAnnotationForQuestions,
    resolveProductionTargetIdForApply,
    cleanupDictionaryReferencesByModels,
});

// Gom dependency dùng chung để đảm bảo topic/lesson dùng cùng quy tắc resolve id.
const approvalApplyTopicLessonDeps = {
    CHANGE_OPERATION,
    getProductionTopicModel,
    getProductionLessonModel,
    sanitizePayloadObject,
    sanitizeId,
    normalizeTopicName,
    toObjectIdIfValid,
    getRequestTestTargetId,
    checkDuplicateTopicNameOnProduction,
    resolveProductionTargetIdForApply,
    normalizeLessonName,
    parseLessonOrder,
    checkDuplicateLessonNameOnProduction,
    checkDuplicateLessonOrderOnProduction,
    normalizeHtmlContent,
    findProductionTopicIdByTestTopicId,
};
const { applyTopicChange } = createApprovalApplyTopicService(approvalApplyTopicLessonDeps);
const { applyLessonChange } = createApprovalApplyLessonService(approvalApplyTopicLessonDeps);

const { applyExamChange } = createApprovalApplyExamService({
    CHANGE_OPERATION,
    getProductionExamModel,
    sanitizePayloadObject,
    getRequestTestTargetId,
    sanitizeId,
    normalizeExamType,
    normalizeExamName,
    normalizeExamTime,
    EXAM_BULK_UPDATE_STATUS_ACTION,
    parseExamBulkUpdateStatusPayload,
    normalizeQuestionContent,
    checkDuplicateExamNameOnProduction,
    mapExamQuestionsToProduction,
    toObjectIdIfValid,
    resolveProductionTargetIdForApply,
});

// Gom dependency dùng chung để đồng bộ quy tắc ngày hiệu lực và trạng thái hiển thị.
const approvalApplyAdsDeps = {
    CHANGE_OPERATION,
    getProductionAnnouncementModel,
    getProductionBannerModel,
    getProductionVideoAdModel,
    sanitizePayloadObject,
    sanitizeId,
    sanitizeText,
    normalizeBoolean,
    normalizeAnnouncementDate,
    normalizeAnnouncementOrders,
    normalizeBannerTitle,
    normalizeVideoAdTitle,
    ensureDateRangeValid,
    isDifferentDate,
    toObjectIdIfValid,
    getRequestTestTargetId,
    resolveProductionTargetIdForApply,
    normalizeAnnouncementOrderUpdates,
    checkDuplicateAnnouncementTitleOnProduction,
    checkDuplicateBannerTitleOnProduction,
    checkDuplicateVideoAdTitleOnProduction,
};
const { applyAnnouncementChange } = createApprovalApplyAnnouncementService(approvalApplyAdsDeps);
const { applyBannerChange } = createApprovalApplyBannerService(approvalApplyAdsDeps);
const { applyVideoAdChange } = createApprovalApplyVideoAdsService(approvalApplyAdsDeps);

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

const { rollbackRejectedRequestOnTest } = createApprovalRollbackExecutionService({
    CHANGE_MODULE,
    CHANGE_OPERATION,
    DICTIONARY_BULK_AUTO_ANNOTATE_ACTION,
    QUESTION_BULK_UPDATE_TOPIC_ACTION,
    QUESTION_BULK_UPDATE_STATUS_ACTION,
    QUESTION_BULK_DELETE_ACTION,
    QUESTION_SYNC_EXAM_HISTORY_ACTION,
    EXAM_BULK_UPDATE_STATUS_ACTION,
    getStagingQuestionModel,
    getStagingEssayModel,
    getStagingDictionaryModel,
    getStagingTopicModel,
    getStagingLessonModel,
    getStagingAnnouncementModel,
    getStagingBannerModel,
    getStagingVideoAdModel,
    getStagingExamModel,
    getRequestTestTargetId,
    toObjectIdIfValid,
    sanitizeId,
    ensureRollbackSnapshot,
    buildRollbackQuestionUpdateData,
    buildRollbackEssayUpdateData,
    buildRollbackDictionaryUpdateData,
    buildRollbackTopicUpdateData,
    buildRollbackLessonUpdateData,
    buildRollbackAnnouncementUpdateData,
    buildRollbackBannerUpdateData,
    buildRollbackVideoAdUpdateData,
    buildRollbackExamUpdateData,
    parseSnapshotDate,
    sanitizePayloadObject,
    normalizeAnnouncementOrderUpdates,
    isDictionaryBulkAutoAnnotatePayload,
    parseDictionaryBulkSnapshotItems,
    parseQuestionBulkUpdateTopicPayload,
    parseQuestionBulkUpdateStatusPayload,
    parseQuestionBulkDeletePayload,
    parseQuestionSyncExamHistoryPayload,
    parseExamBulkUpdateStatusPayload,
    syncBulkDictionaryAutoAnnotationForQuestions,
    syncDictionaryAutoAnnotationForQuestions,
    cleanupDictionaryReferencesByModels,
    parseLessonOrder,
});

export const shouldQueueOperation = (moduleName) => {
    return isModuleApprovalEnabled(moduleName);
};

const REQUEST_APPROVE_ALL_ACTION_MODE = {
    STRICT: 'strict',
    BEST_EFFORT: 'best_effort',
};

const REQUEST_APPROVE_ALL_JOB_STATUS = {
    PENDING: 'pending',
    RUNNING: 'running',
    COMPLETED: 'completed',
    FAILED: 'failed',
};

const REQUEST_APPROVE_ALL_JOB_TTL_MS = 60 * 60 * 1000;
const requestApproveAllJobStore = new Map();
let isRequestApproveAllSyncRunning = false;

const normalizeRequestApproveAllMode = (value) => (
    value === REQUEST_APPROVE_ALL_ACTION_MODE.BEST_EFFORT
        ? REQUEST_APPROVE_ALL_ACTION_MODE.BEST_EFFORT
        : REQUEST_APPROVE_ALL_ACTION_MODE.STRICT
);

const cleanupExpiredRequestApproveAllJobs = () => {
    const now = Date.now();
    for (const [jobId, job] of requestApproveAllJobStore.entries()) {
        if (!job) {
            requestApproveAllJobStore.delete(jobId);
            continue;
        }

        // Giữ lại job đang chạy để frontend tiếp tục polling trạng thái.
        if (job.status === REQUEST_APPROVE_ALL_JOB_STATUS.RUNNING) continue;
        if (!job.expiresAt || job.expiresAt > now) continue;

        requestApproveAllJobStore.delete(jobId);
    }
};

const getRunningRequestApproveAllJob = (excludeJobId = '') => {
    cleanupExpiredRequestApproveAllJobs();
    const normalizedExcludeJobId = sanitizeId(excludeJobId);
    for (const job of requestApproveAllJobStore.values()) {
        if (!job) continue;
        const currentJobId = sanitizeId(job.jobId);
        // Loại trừ job hiện tại để tránh tự chặn trong luồng xử lý nền.
        if (normalizedExcludeJobId && currentJobId === normalizedExcludeJobId) continue;
        if (
            job.status === REQUEST_APPROVE_ALL_JOB_STATUS.PENDING
            || job.status === REQUEST_APPROVE_ALL_JOB_STATUS.RUNNING
        ) {
            return job;
        }
    }
    return null;
};

const ensureNoRunningRequestApproveAllJob = ({ excludeJobId = '' } = {}) => {
    if (isRequestApproveAllSyncRunning) {
        const error = new Error('Đang có một tác vụ duyệt tất cả request chạy đồng bộ. Vui lòng thử lại sau.');
        error.status = 409;
        throw error;
    }

    const runningJob = getRunningRequestApproveAllJob(excludeJobId);
    if (!runningJob) return;

    const error = new Error(
        `Đang có một tác vụ duyệt tất cả chạy nền (job ${runningJob.jobId}). Vui lòng đợi tác vụ hiện tại hoàn tất.`
    );
    error.status = 409;
    throw error;
};

const mapRequestApproveAllJob = (job) => ({
    jobId: sanitizeId(job?.jobId),
    action: 'approve-all',
    mode: sanitizeId(job?.mode),
    status: sanitizeId(job?.status),
    filter: job?.filter || {},
    createdAt: job?.createdAt || null,
    startedAt: job?.startedAt || null,
    finishedAt: job?.finishedAt || null,
    expiresAt: job?.expiresAt || null,
    result: job?.status === REQUEST_APPROVE_ALL_JOB_STATUS.COMPLETED ? (job?.result || null) : null,
    error: job?.status === REQUEST_APPROVE_ALL_JOB_STATUS.FAILED ? (job?.error || null) : null,
});

const getRequestApproveAllJobStatus = (jobId) => {
    cleanupExpiredRequestApproveAllJobs();
    const normalizedJobId = sanitizeId(jobId);
    if (!normalizedJobId) {
        const error = new Error('Thiếu mã job duyệt tất cả request.');
        error.status = 400;
        throw error;
    }

    const job = requestApproveAllJobStore.get(normalizedJobId);
    if (!job) {
        const error = new Error('Không tìm thấy job duyệt tất cả request hoặc job đã hết hạn.');
        error.status = 404;
        throw error;
    }
    return mapRequestApproveAllJob(job);
};

const normalizeApproveAllFilter = (query = {}) => {
    const parsedQuery = parseListQuery(query);
    const normalizedStatus = sanitizeId(parsedQuery.status) || CHANGE_STATUS.PENDING;

    if (![CHANGE_STATUS.PENDING, CHANGE_STATUS.FAILED].includes(normalizedStatus)) {
        const error = new Error('Bộ lọc trạng thái duyệt tất cả chỉ hỗ trợ PENDING hoặc FAILED.');
        error.status = 400;
        throw error;
    }

    return {
        status: normalizedStatus,
        module: sanitizeId(parsedQuery.module),
        operation: sanitizeId(parsedQuery.operation),
        search: sanitizeId(parsedQuery.search),
    };
};

const buildApproveAllMongoFilter = (filter = {}) => {
    const normalizedFilter = normalizeApproveAllFilter(filter);
    const baseFilter = buildListFilter(normalizedFilter);
    baseFilter.status = normalizedFilter.status;
    return {
        mongoFilter: baseFilter,
        normalizedFilter,
    };
};

const runApproveAllRequestsOperation = async ({
    reviewer,
    reviewNote = '',
    mode = REQUEST_APPROVE_ALL_ACTION_MODE.STRICT,
    filter = {},
    excludeJobId = '',
}) => {
    ensureNoRunningRequestApproveAllJob({ excludeJobId });
    isRequestApproveAllSyncRunning = true;

    try {
        const normalizedMode = normalizeRequestApproveAllMode(mode);
        const { mongoFilter, normalizedFilter } = buildApproveAllMongoFilter(filter);
        const ChangeRequest = getChangeRequestModel();
        const requestDocs = await ChangeRequest.find(mongoFilter).sort({ createdAt: 1, batchOrder: 1, _id: 1 });
        const shouldHaltOnError = normalizedMode === REQUEST_APPROVE_ALL_ACTION_MODE.STRICT;

        const results = [];
        for (const requestDoc of requestDocs) {
            const requestId = sanitizeId(requestDoc?.requestId);
            try {
                let response = null;
                if (requestDoc.status === CHANGE_STATUS.FAILED) {
                    response = await retryChangeRequest(requestId, reviewer, reviewNote);
                } else if (requestDoc.status === CHANGE_STATUS.PENDING) {
                    response = await approveChangeRequest(requestId, reviewer, reviewNote);
                } else {
                    results.push({
                        requestId,
                        status: 'skipped',
                        message: 'Request không còn ở trạng thái có thể duyệt.',
                    });
                    continue;
                }

                if (response?.status === CHANGE_STATUS.APPLIED) {
                    results.push({
                        requestId,
                        status: 'success',
                        nextStatus: CHANGE_STATUS.APPLIED,
                        message: 'Đã áp dụng thay đổi thành công.',
                    });
                    continue;
                }

                results.push({
                    requestId,
                    status: 'failed',
                    nextStatus: response?.status || '',
                    message: response?.apply?.lastError || 'Duyệt thành công nhưng áp dụng thay đổi thất bại.',
                });
                if (shouldHaltOnError) break;
            } catch (error) {
                results.push({
                    requestId,
                    status: 'failed',
                    message: error?.message || 'Không thể duyệt request.',
                });
                if (shouldHaltOnError) break;
            }
        }

        const processedRequestIds = new Set(results.map((item) => sanitizeId(item.requestId)).filter(Boolean));
        if (shouldHaltOnError) {
            requestDocs
                .map((item) => sanitizeId(item?.requestId))
                .filter((requestId) => requestId && !processedRequestIds.has(requestId))
                .forEach((requestId) => {
                    results.push({
                        requestId,
                        status: 'skipped',
                        message: 'Bị bỏ qua do dừng theo chế độ strict.',
                    });
                });
        }

        const successCount = results.filter((item) => item.status === 'success').length;
        const failedCount = results.filter((item) => item.status === 'failed').length;
        const skippedCount = results.filter((item) => item.status === 'skipped').length;

        return {
            operation: {
                mode: normalizedMode,
                order: 'oldest_first',
                halted: shouldHaltOnError && failedCount > 0,
                success: successCount,
                failed: failedCount,
                skipped: skippedCount,
                totalCandidates: requestDocs.length,
                totalProcessed: results.length,
                results,
            },
            filter: normalizedFilter,
        };
    } finally {
        isRequestApproveAllSyncRunning = false;
    }
};

const startApproveAllRequestsJob = async ({
    reviewer,
    reviewNote = '',
    mode = REQUEST_APPROVE_ALL_ACTION_MODE.STRICT,
    filter = {},
}) => {
    ensureNoRunningRequestApproveAllJob();

    const normalizedMode = normalizeRequestApproveAllMode(mode);
    const normalizedFilter = normalizeApproveAllFilter(filter);
    const jobId = randomUUID();
    const now = Date.now();
    const job = {
        jobId,
        action: 'approve-all',
        mode: normalizedMode,
        status: REQUEST_APPROVE_ALL_JOB_STATUS.PENDING,
        filter: normalizedFilter,
        createdAt: now,
        startedAt: null,
        finishedAt: null,
        expiresAt: now + REQUEST_APPROVE_ALL_JOB_TTL_MS,
        result: null,
        error: null,
    };

    requestApproveAllJobStore.set(jobId, job);

    setImmediate(async () => {
        const runningJob = requestApproveAllJobStore.get(jobId);
        if (!runningJob) return;

        runningJob.status = REQUEST_APPROVE_ALL_JOB_STATUS.RUNNING;
        runningJob.startedAt = Date.now();
        runningJob.expiresAt = runningJob.startedAt + REQUEST_APPROVE_ALL_JOB_TTL_MS;
        requestApproveAllJobStore.set(jobId, runningJob);

        try {
            const result = await runApproveAllRequestsOperation({
                reviewer,
                reviewNote,
                mode: normalizedMode,
                filter: normalizedFilter,
                excludeJobId: jobId,
            });

            runningJob.status = REQUEST_APPROVE_ALL_JOB_STATUS.COMPLETED;
            runningJob.result = result;
            runningJob.error = null;
        } catch (error) {
            runningJob.status = REQUEST_APPROVE_ALL_JOB_STATUS.FAILED;
            runningJob.result = null;
            runningJob.error = {
                message: error?.message || 'Xử lý duyệt tất cả request thất bại.',
            };
        } finally {
            runningJob.finishedAt = Date.now();
            runningJob.expiresAt = runningJob.finishedAt + REQUEST_APPROVE_ALL_JOB_TTL_MS;
            requestApproveAllJobStore.set(jobId, runningJob);
        }
    });

    return mapRequestApproveAllJob(job);
};

export {
    createChangeRequest,
    listChangeRequests,
    getChangeRequestByRequestId,
    getChangeRequestDetailByRequestId,
    runApproveAllRequestsOperation,
    startApproveAllRequestsJob,
    getRequestApproveAllJobStatus,
};
const {
    approveChangeRequest: approveChangeRequestHandler,
    rejectChangeRequest: rejectChangeRequestHandler,
    retryChangeRequest: retryChangeRequestHandler,
} = createApprovalRequestReviewService({
    CHANGE_OPERATION,
    CHANGE_STATUS,
    sanitizeId,
    sanitizeRequester,
    getChangeRequestModel,
    getChangeRequestByRequestId,
    ensureNoBlockingPreviousRequests,
    applyChangeByModule,
    mapChangeRequest,
    rollbackRejectedRequestOnTest,
    syncTargetMapAfterApply,
    getRequestTestTargetId,
});

export const approveChangeRequest = (requestId, reviewer, reviewNote = '') => (
    approveChangeRequestHandler(requestId, reviewer, reviewNote)
);

export const rejectChangeRequest = (requestId, reviewer, reviewNote = '') => (
    rejectChangeRequestHandler(requestId, reviewer, reviewNote)
);

export const retryChangeRequest = (requestId, reviewer, reviewNote = '') => (
    retryChangeRequestHandler(requestId, reviewer, reviewNote)
);

export default {
    shouldQueueOperation,
    createChangeRequest,
    listChangeRequests,
    getChangeRequestByRequestId,
    getChangeRequestDetailByRequestId,
    approveChangeRequest,
    rejectChangeRequest,
    retryChangeRequest,
    runApproveAllRequestsOperation,
    startApproveAllRequestsJob,
    getRequestApproveAllJobStatus,
    CHANGE_MODULE,
    CHANGE_OPERATION,
    CHANGE_STATUS,
};

