import { CHANGE_MODULE, CHANGE_OPERATION } from '../../models/ChangeRequest.js';
import {
    getMappedTestTargetId,
    upsertChangeTargetMap,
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
} from '../production/productionModelService.js';
import { decodeTextWithAnnotationMarkup } from '../../utils/annotationMarkup.js';
import {
    normalizeHtmlContent,
    normalizeQuestionContent,
} from '../../utils/textSanitizer.js';
import { buildStoredEssayPayloadWithMarkup, buildStoredQuestionPayloadWithMarkup } from '../../utils/questionAnnotationStorage.js';
import { mergeMissingQuestionAudioKeys } from '../../utils/questionAudioPayload.js';
import { extractS3KeyFromUrl } from '../storage/s3StorageService.js';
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
    getStagingAnnouncementModel,
    getStagingBannerModel,
    getStagingDictionaryModel,
    getStagingEssayModel,
    getStagingExamModel,
    getStagingLessonModel,
    getStagingQuestionModel,
    getStagingTopicModel,
    getStagingVideoAdModel,
    getStagingExamHistoryModel,
} from './core/stagingModelService.js';
import {
    DICTIONARY_BULK_AUTO_ANNOTATE_ACTION,
    createFlexibleRegex,
    ensureDateRangeValid,
    isDifferentDate,
    normalizeAnnouncementDate,
    normalizeAnnouncementOrderUpdatesStrict,
    normalizeBannerTitle,
    normalizeBoolean,
    normalizeDictionaryDefinition,
    normalizeDictionaryTerm,
    normalizeExamName,
    normalizeEssayPayloadForSave,
    normalizeExamQuestions,
    normalizeExamTime,
    normalizeExamType,
    normalizeLessonName,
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
    normalizeTopicName,
    normalizeVideoAdTitle,
    sanitizeMultipleChoiceOptionsForCompare,
} from './core/sharedService.js';
import {
    mapAnnouncementDoc,
    mapBannerDoc,
    mapDictionaryAutoAnnotateSnapshotItem,
    mapDictionaryDoc,
    mapEssayDoc,
    mapExamDoc,
    mapLessonDoc,
    mapQuestionDoc,
    mapTopicDoc,
    mapVideoAdDoc,
} from './core/presentationService.js';
import { createApprovalStagingDictionaryService } from './staging/dictionary/stagingDictionaryService.js';
import { createApprovalStagingAnnouncementService } from './staging/announcement/stagingAnnouncementService.js';
import { createApprovalStagingBannerService } from './staging/banner/stagingBannerService.js';
import { createApprovalStagingVideoAdsService } from './staging/videoAds/stagingVideoAdsService.js';
import { createApprovalStagingTopicService } from './staging/topic/stagingTopicService.js';
import { createApprovalStagingLessonService } from './staging/lesson/stagingLessonService.js';
import { createApprovalStagingExamService } from './staging/exam/stagingExamService.js';
import { createApprovalStagingQuestionService } from './staging/question/stagingQuestionService.js';
import { createApprovalStagingEssayService } from './staging/essay/stagingEssayService.js';
const isApprovalDebugEnabled = String(process.env.APPROVAL_DEBUG || '').toLowerCase() === 'true';

const normalizeComparableContent = (value) => normalizeQuestionContent(value).toLowerCase();
const normalizeAnnouncementTitle = (value) => normalizeQuestionContent(value);
const normalizeAnnouncementOrderUpdates = (updates = []) =>
    normalizeAnnouncementOrderUpdatesStrict(updates);
const debugLog = (...args) => {
    if (!isApprovalDebugEnabled) return;
    console.log('[approval-staging]', ...args);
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

// Dùng chung dependency staging cho question/essay để giữ quy tắc map dữ liệu đồng nhất.
const approvalStagingQuestionEssayDeps = {
    CHANGE_MODULE,
    CHANGE_OPERATION,
    getMappedTestTargetId,
    upsertResolvedMap,
    getStagingQuestionModel,
    getStagingEssayModel,
    getProductionQuestionModel,
    getProductionEssayModel,
    normalizeQuestionPayloadForSave,
    normalizeEssayPayloadForSave,
    buildStoredQuestionPayloadWithMarkup,
    buildStoredEssayPayloadWithMarkup,
    sanitizeId,
    normalizeQuestionContent,
    decodeTextWithAnnotationMarkup,
    buildMultipleChoiceContentKey,
    sanitizeMultipleChoiceOptionsForCompare,
    buildMultipleChoiceOptionState,
    pickBestCompatibleOptionCandidate,
    QUESTION_BULK_UPDATE_TOPIC_ACTION,
    parseQuestionBulkUpdateTopicPayload,
    QUESTION_BULK_UPDATE_STATUS_ACTION,
    parseQuestionBulkUpdateStatusPayload,
    QUESTION_BULK_DELETE_ACTION,
    parseQuestionBulkDeletePayload,
    QUESTION_SYNC_EXAM_HISTORY_ACTION,
    parseQuestionSyncExamHistoryPayload,
    mergeMissingQuestionAudioKeys,
    extractS3KeyFromUrl,
    debugLog,
    getStagingExamHistoryModel,
};
const {
    stageCreateQuestion,
    stageUpdateQuestion,
    stageDeleteQuestion,
    stageBulkUpdateQuestionTopicNumber,
    stageBulkUpdateQuestionStatus,
    stageBulkDeleteQuestion,
    stageSyncQuestionExamHistories,
} = createApprovalStagingQuestionService(approvalStagingQuestionEssayDeps);
const {
    stageCreateEssay,
    stageUpdateEssay,
    stageDeleteEssay,
} = createApprovalStagingEssayService(approvalStagingQuestionEssayDeps);

// Dùng chung dependency staging cho topic/lesson/exam để tối ưu tái sử dụng resolver.
const approvalStagingLearningExamDeps = {
    CHANGE_MODULE,
    getMappedTestTargetId,
    upsertResolvedMap,
    getStagingTopicModel,
    getStagingLessonModel,
    getStagingExamModel,
    getStagingQuestionModel,
    getStagingEssayModel,
    getProductionTopicModel,
    getProductionLessonModel,
    getProductionExamModel,
    createFlexibleRegex,
    normalizeTopicName,
    normalizeLessonName,
    parseLessonOrder,
    sanitizeId,
    normalizeHtmlContent,
    normalizeExamType,
    normalizeExamName,
    normalizeExamTime,
    normalizeExamQuestions,
    decodeTextWithAnnotationMarkup,
    normalizeComparableContent,
    EXAM_BULK_UPDATE_STATUS_ACTION,
    parseExamBulkUpdateStatusPayload,
};
const {
    stageCreateTopic,
    stageUpdateTopic,
    stageDeleteTopic,
} = createApprovalStagingTopicService(approvalStagingLearningExamDeps);
const {
    stageCreateLesson,
    stageUpdateLesson,
    stageDeleteLesson,
} = createApprovalStagingLessonService(approvalStagingLearningExamDeps);
const {
    stageCreateExam,
    stageUpdateExam,
    stageDeleteExam,
    stageBulkUpdateExamStatus,
} = createApprovalStagingExamService(approvalStagingLearningExamDeps);

// Dùng chung dependency staging cho announcement/banner/videoAds để đồng nhất xử lý lịch hiển thị.
const approvalStagingAdsDeps = {
    CHANGE_MODULE,
    getMappedTestTargetId,
    upsertResolvedMap,
    getStagingAnnouncementModel,
    getStagingBannerModel,
    getStagingVideoAdModel,
    getProductionAnnouncementModel,
    getProductionBannerModel,
    getProductionVideoAdModel,
    createFlexibleRegex,
    ensureDateRangeValid,
    isDifferentDate,
    normalizeAnnouncementDate,
    normalizeAnnouncementOrderUpdates,
    normalizeBannerTitle,
    normalizeBoolean,
    sanitizeId,
    normalizeVideoAdTitle,
    normalizeAnnouncementTitle,
    normalizeAnnouncementOrders,
};
const {
    stageCreateAnnouncement,
    stageUpdateAnnouncement,
    stageReorderAnnouncementPriorities,
    stageDeleteAnnouncement,
} = createApprovalStagingAnnouncementService(approvalStagingAdsDeps);
const {
    stageCreateBanner,
    stageUpdateBanner,
    stageDeleteBanner,
} = createApprovalStagingBannerService(approvalStagingAdsDeps);
const {
    stageCreateVideoAd,
    stageUpdateVideoAd,
    stageDeleteVideoAd,
} = createApprovalStagingVideoAdsService(approvalStagingAdsDeps);

const {
    stageCreateDictionary,
    stageUpdateDictionary,
    stageBulkUpdateDictionaryAutoAnnotate,
    stageDeleteDictionary,
} = createApprovalStagingDictionaryService({
    CHANGE_MODULE,
    DICTIONARY_BULK_AUTO_ANNOTATE_ACTION,
    getMappedTestTargetId,
    upsertResolvedMap,
    getStagingDictionaryModel,
    getStagingQuestionModel,
    getStagingEssayModel,
    getProductionDictionaryModel,
    createFlexibleRegex,
    normalizeDictionaryTerm,
    normalizeDictionaryDefinition,
    parseDictionaryBulkAutoAnnotatePayload,
    sanitizeId,
    syncDictionaryAutoAnnotationForQuestions,
    syncBulkDictionaryAutoAnnotationForQuestions,
    cleanupDictionaryReferencesByModels,
    mapDictionaryAutoAnnotateSnapshotItem,
});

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
            const syncExamHistoryPayload = parseQuestionSyncExamHistoryPayload(payload || {});
            if (syncExamHistoryPayload) {
                const stagedResult = await stageSyncQuestionExamHistories({
                    category,
                    targetId,
                    payload: payload || {},
                });
                return {
                    staged: true,
                    testTargetId: sanitizeId(stagedResult?.testTargetId),
                    stagedData: {
                        action: QUESTION_SYNC_EXAM_HISTORY_ACTION,
                        matchedHistoryDocs: stagedResult.matchedHistoryDocs,
                        matchedAnswers: stagedResult.matchedAnswers,
                        outdatedHistoryDocs: stagedResult.outdatedHistoryDocs,
                        outdatedAnswers: stagedResult.outdatedAnswers,
                        skippedAnswers: stagedResult.skippedAnswers,
                    },
                    preview: {
                        before: stagedResult.before,
                        after: stagedResult.after,
                    },
                };
            }

            const bulkPayload = parseQuestionBulkUpdateTopicPayload(payload || {});
            if (bulkPayload) {
                const stagedResult = await stageBulkUpdateQuestionTopicNumber({
                    payload: payload || {},
                });
                return {
                    staged: true,
                    testTargetId: '',
                    stagedData: {
                        action: QUESTION_BULK_UPDATE_TOPIC_ACTION,
                        topicNumber: stagedResult.topicNumber,
                        totalTargets: stagedResult.totalTargets,
                        resolvedTargets: stagedResult.resolvedTargets,
                        changedCount: stagedResult.changedCount,
                        skippedCount: stagedResult.skippedCount,
                        unresolvedCount: stagedResult.unresolvedQuestionIds.length,
                    },
                    preview: {
                        before: {
                            action: QUESTION_BULK_UPDATE_TOPIC_ACTION,
                            topicNumber: stagedResult.topicNumber,
                            totalTargets: stagedResult.totalTargets,
                            resolvedTargets: stagedResult.resolvedTargets,
                            changedCount: stagedResult.changedCount,
                            skippedCount: stagedResult.skippedCount,
                            sourceQuestionIds: stagedResult.sourceQuestionIds,
                            changedQuestionIds: stagedResult.changedQuestionIds,
                            unresolvedQuestionIds: stagedResult.unresolvedQuestionIds,
                            items: stagedResult.beforeItems,
                        },
                        after: {
                            action: QUESTION_BULK_UPDATE_TOPIC_ACTION,
                            topicNumber: stagedResult.topicNumber,
                            totalTargets: stagedResult.totalTargets,
                            resolvedTargets: stagedResult.resolvedTargets,
                            changedCount: stagedResult.changedCount,
                            skippedCount: stagedResult.skippedCount,
                            sourceQuestionIds: stagedResult.sourceQuestionIds,
                            changedQuestionIds: stagedResult.changedQuestionIds,
                            unresolvedQuestionIds: stagedResult.unresolvedQuestionIds,
                            items: stagedResult.afterItems,
                        },
                    },
                };
            }

            const bulkStatusPayload = parseQuestionBulkUpdateStatusPayload(payload || {});
            if (bulkStatusPayload) {
                const stagedResult = await stageBulkUpdateQuestionStatus({
                    payload: payload || {},
                });
                return {
                    staged: true,
                    testTargetId: '',
                    stagedData: {
                        action: QUESTION_BULK_UPDATE_STATUS_ACTION,
                        status: stagedResult.status,
                        totalTargets: stagedResult.totalTargets,
                        resolvedTargets: stagedResult.resolvedTargets,
                        changedCount: stagedResult.changedCount,
                        skippedCount: stagedResult.skippedCount,
                        unresolvedCount: stagedResult.unresolvedQuestionIds.length,
                    },
                    preview: {
                        before: {
                            action: QUESTION_BULK_UPDATE_STATUS_ACTION,
                            status: stagedResult.status,
                            totalTargets: stagedResult.totalTargets,
                            resolvedTargets: stagedResult.resolvedTargets,
                            changedCount: stagedResult.changedCount,
                            skippedCount: stagedResult.skippedCount,
                            sourceQuestionIds: stagedResult.sourceQuestionIds,
                            changedQuestionIds: stagedResult.changedQuestionIds,
                            unresolvedQuestionIds: stagedResult.unresolvedQuestionIds,
                            items: stagedResult.beforeItems,
                        },
                        after: {
                            action: QUESTION_BULK_UPDATE_STATUS_ACTION,
                            status: stagedResult.status,
                            totalTargets: stagedResult.totalTargets,
                            resolvedTargets: stagedResult.resolvedTargets,
                            changedCount: stagedResult.changedCount,
                            skippedCount: stagedResult.skippedCount,
                            sourceQuestionIds: stagedResult.sourceQuestionIds,
                            changedQuestionIds: stagedResult.changedQuestionIds,
                            unresolvedQuestionIds: stagedResult.unresolvedQuestionIds,
                            items: stagedResult.afterItems,
                        },
                    },
                };
            }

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
            const bulkDeletePayload = parseQuestionBulkDeletePayload(payload || {});
            if (bulkDeletePayload) {
                const stagedResult = await stageBulkDeleteQuestion({
                    payload: payload || {},
                });
                return {
                    staged: true,
                    testTargetId: '',
                    stagedData: {
                        action: QUESTION_BULK_DELETE_ACTION,
                        totalTargets: stagedResult.totalTargets,
                        resolvedTargets: stagedResult.resolvedTargets,
                        deletedCount: stagedResult.deletedCount,
                        skippedCount: stagedResult.skippedCount,
                        unresolvedCount: stagedResult.unresolvedQuestionIds.length,
                    },
                    preview: {
                        before: {
                            action: QUESTION_BULK_DELETE_ACTION,
                            totalTargets: stagedResult.totalTargets,
                            resolvedTargets: stagedResult.resolvedTargets,
                            deletedCount: stagedResult.deletedCount,
                            skippedCount: stagedResult.skippedCount,
                            sourceQuestionIds: stagedResult.sourceQuestionIds,
                            deletedQuestionIds: stagedResult.deletedQuestionIds,
                            unresolvedQuestionIds: stagedResult.unresolvedQuestionIds,
                            items: (Array.isArray(stagedResult.beforeItems) ? stagedResult.beforeItems : [])
                                .map((item) => mapQuestionDoc(item))
                                .filter(Boolean),
                        },
                        after: {
                            action: QUESTION_BULK_DELETE_ACTION,
                            totalTargets: stagedResult.totalTargets,
                            resolvedTargets: stagedResult.resolvedTargets,
                            deletedCount: stagedResult.deletedCount,
                            skippedCount: stagedResult.skippedCount,
                            sourceQuestionIds: stagedResult.sourceQuestionIds,
                            deletedQuestionIds: stagedResult.deletedQuestionIds,
                            unresolvedQuestionIds: stagedResult.unresolvedQuestionIds,
                            items: [],
                        },
                    },
                };
            }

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
            const bulkStatusPayload = parseExamBulkUpdateStatusPayload(payload || {});
            if (bulkStatusPayload) {
                const stagedResult = await stageBulkUpdateExamStatus({
                    payload: payload || {},
                });
                return {
                    staged: true,
                    testTargetId: '',
                    stagedData: {
                        action: EXAM_BULK_UPDATE_STATUS_ACTION,
                        status: stagedResult.status,
                        totalTargets: stagedResult.totalTargets,
                        resolvedTargets: stagedResult.resolvedTargets,
                        changedCount: stagedResult.changedCount,
                        skippedCount: stagedResult.skippedCount,
                        unresolvedCount: stagedResult.unresolvedExamIds.length,
                    },
                    preview: {
                        before: {
                            action: EXAM_BULK_UPDATE_STATUS_ACTION,
                            status: stagedResult.status,
                            totalTargets: stagedResult.totalTargets,
                            resolvedTargets: stagedResult.resolvedTargets,
                            changedCount: stagedResult.changedCount,
                            skippedCount: stagedResult.skippedCount,
                            sourceExamIds: stagedResult.sourceExamIds,
                            changedExamIds: stagedResult.changedExamIds,
                            unresolvedExamIds: stagedResult.unresolvedExamIds,
                            items: stagedResult.beforeItems,
                        },
                        after: {
                            action: EXAM_BULK_UPDATE_STATUS_ACTION,
                            status: stagedResult.status,
                            totalTargets: stagedResult.totalTargets,
                            resolvedTargets: stagedResult.resolvedTargets,
                            changedCount: stagedResult.changedCount,
                            skippedCount: stagedResult.skippedCount,
                            sourceExamIds: stagedResult.sourceExamIds,
                            changedExamIds: stagedResult.changedExamIds,
                            unresolvedExamIds: stagedResult.unresolvedExamIds,
                            items: stagedResult.afterItems,
                        },
                    },
                };
            }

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
            const hasPriorityReorderPayload = Array.isArray(payload?.orderUpdates);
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
                        changedFields: ['order', 'reorderItems'],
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


