export const createApprovalApplyQuestionService = (deps = {}) => {
    const {
        CHANGE_OPERATION,
        getProductionQuestionModel,
        getProductionExamModel,
        getProductionExamHistoryModel,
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
    } = deps;
    const QUESTION_BULK_UPDATE_TARGET_ID = 'BULK_TOPIC_UPDATE';
    const QUESTION_BULK_STATUS_UPDATE_TARGET_ID = 'BULK_STATUS_UPDATE';
    const QUESTION_BULK_DELETE_TARGET_ID = 'BULK_QUESTION_DELETE';
    const buildExamHistoryQuestionIdCandidates = (questionId) => {
        const normalizedQuestionId = sanitizeId(questionId);
        if (!normalizedQuestionId) return [];

        const candidates = [normalizedQuestionId];
        const objectId = toObjectIdIfValid(normalizedQuestionId);
        if (objectId) {
            candidates.push(objectId);
        }
        return candidates;
    };
    const buildQuestionSnapshotForExamHistory = (questionData = {}) => ({
        content: decodeTextWithAnnotationMarkup(questionData?.content || '').text,
        options: Array.isArray(questionData?.options)
            ? questionData.options.map((option, index) => ({
                key: sanitizeId(option?.key || String.fromCharCode(65 + index)).toUpperCase(),
                text: decodeTextWithAnnotationMarkup(option?.text || '').text,
                isCorrect: Boolean(option?.isCorrect),
            }))
            : [],
        explanation: decodeTextWithAnnotationMarkup(questionData?.explanation || '').text,
        questionStatus: sanitizeId(questionData?.status) || 'active',
    });

    const buildContentFingerprint = (value) => normalizeQuestionContent(value).toLowerCase();
    const buildProductionFingerprintMap = (docs = []) => {
        const candidateMap = new Map();
        docs.forEach((item) => {
            const categoryKey = sanitizeId(item?.category);
            const fingerprint = buildContentFingerprint(
                decodeTextWithAnnotationMarkup(item?.content || '').text
            );
            const id = sanitizeId(item?._id);
            if (!categoryKey || !fingerprint || !id) return;

            const mapKey = `${categoryKey}::${fingerprint}`;
            if (!candidateMap.has(mapKey)) {
                candidateMap.set(mapKey, []);
            }
            candidateMap.get(mapKey).push(id);
        });
        return candidateMap;
    };
    const resolveSingleIdByFingerprint = (candidateMap, category, contentFingerprint) => {
        const mapKey = `${sanitizeId(category)}::${sanitizeId(contentFingerprint)}`;
        const candidates = Array.isArray(candidateMap?.get(mapKey))
            ? candidateMap.get(mapKey)
            : [];
        // Chỉ fallback khi fingerprint map ra đúng 1 bản ghi để tránh map nhầm dữ liệu.
        if (candidates.length !== 1) return '';
        return sanitizeId(candidates[0]);
    };

    // Thu thập audioKey của câu hỏi và đáp án để tính phần dư cần xóa trên S3.
    // Ưu tiên audioKey mới; chỉ fallback sang voiceUrl khi audioKey chưa tồn tại.
    const collectQuestionAudioKeys = (questionData = {}) => {
        const keySet = new Set();
        const pushKey = (value) => {
            const normalizedKey = sanitizeId(value);
            if (normalizedKey) keySet.add(normalizedKey);
        };

        const questionAudioKey = sanitizeId(questionData?.audioKey);
        if (questionAudioKey) {
            pushKey(questionAudioKey);
        } else {
            pushKey(extractS3KeyFromUrl ? extractS3KeyFromUrl(questionData?.voiceUrl) : '');
        }

        (Array.isArray(questionData?.options) ? questionData.options : []).forEach((option) => {
            const optionAudioKey = sanitizeId(option?.audioKey);
            if (optionAudioKey) {
                pushKey(optionAudioKey);
            } else {
                pushKey(extractS3KeyFromUrl ? extractS3KeyFromUrl(option?.voiceUrl) : '');
            }
        });
        return keySet;
    };

    // Tạo prefix thư mục audio theo ID câu hỏi để quét file mồ côi.
    const buildQuestionVoiceRootPrefix = (questionId = '') => {
        const normalizedQuestionId = sanitizeId(questionId);
        if (!normalizedQuestionId) return '';
        return `voices/questions/${normalizedQuestionId}`;
    };

    // Dọn audio S3 sau khi update/delete: xóa key cũ không còn tham chiếu + key mồ côi theo prefix.
    const cleanupObsoleteQuestionAudioKeys = async ({
        beforeQuestion = null,
        afterQuestion = null,
        questionId = '',
    } = {}) => {
        if (typeof deleteS3ObjectByKey !== 'function') return;

        const beforeKeys = collectQuestionAudioKeys(beforeQuestion);
        const afterKeys = collectQuestionAudioKeys(afterQuestion);
        const obsoleteKeys = [...beforeKeys].filter((key) => !afterKeys.has(key));

        const resolvedQuestionId = sanitizeId(questionId || afterQuestion?._id || beforeQuestion?._id);
        const questionVoiceRootPrefix = buildQuestionVoiceRootPrefix(resolvedQuestionId);
        let orphanKeysByPrefix = [];
        if (questionVoiceRootPrefix && typeof listS3ObjectKeysByPrefix === 'function') {
            try {
                const allKeysInQuestionVoiceFolder = await listS3ObjectKeysByPrefix(questionVoiceRootPrefix);
                orphanKeysByPrefix = allKeysInQuestionVoiceFolder.filter((objectKey) => !afterKeys.has(objectKey));
            } catch (error) {
                console.error('Không thể quét thư mục audio câu hỏi trên S3 trong bước apply request.', {
                    questionId: resolvedQuestionId,
                    prefix: questionVoiceRootPrefix,
                    error: error?.message || error || 'unknown_error',
                });
            }
        }

        const keysToDelete = Array.from(new Set([
            ...obsoleteKeys,
            ...orphanKeysByPrefix,
        ]));
        if (keysToDelete.length === 0) return;

        const deleteResults = await Promise.allSettled(
            keysToDelete.map((objectKey) => deleteS3ObjectByKey(objectKey))
        );
        deleteResults.forEach((result, index) => {
            if (result.status === 'fulfilled') return;
            console.error('Không thể xóa audio cũ trên S3 trong bước apply request.', {
                questionId: resolvedQuestionId,
                objectKey: keysToDelete[index],
                error: result.reason?.message || result.reason || 'unknown_error',
            });
        });
    };
    const parseBulkPayloadFromPreview = (changeRequest, action) => {
        const preview = sanitizePayloadObject(changeRequest?.preview);
        const afterData = sanitizePayloadObject(preview?.after);
        const beforeData = sanitizePayloadObject(preview?.before);
        const payloadData = sanitizePayloadObject(changeRequest?.payload);
        const resolvedAfterAction = sanitizeId(afterData?.action);
        const resolvedBeforeAction = sanitizeId(beforeData?.action);
        const hasActionOnPreview = resolvedAfterAction === action || resolvedBeforeAction === action;
        if (!hasActionOnPreview) return null;

        const previewItems = Array.isArray(afterData?.items)
            ? afterData.items
            : (Array.isArray(beforeData?.items) ? beforeData.items : []);
        const previewSourceQuestionIds = Array.isArray(afterData?.sourceQuestionIds)
            ? afterData.sourceQuestionIds
            : (Array.isArray(beforeData?.sourceQuestionIds) ? beforeData.sourceQuestionIds : []);
        const previewTopicNumber = (
            afterData?.topicNumber
            ?? beforeData?.topicNumber
            ?? payloadData?.topicNumber
            ?? null
        );
        const previewTotalTargets = (
            afterData?.totalTargets
            ?? beforeData?.totalTargets
            ?? payloadData?.totalTargets
            ?? null
        );
        const previewStatus = (
            afterData?.status
            ?? beforeData?.status
            ?? payloadData?.status
            ?? ''
        );

        if (action === QUESTION_BULK_UPDATE_TOPIC_ACTION) {
            return parseQuestionBulkUpdateTopicPayload({
                action,
                topicNumber: previewTopicNumber,
                totalTargets: previewTotalTargets,
                items: previewItems,
                sourceQuestionIds: previewSourceQuestionIds,
            });
        }

        if (action === QUESTION_BULK_UPDATE_STATUS_ACTION) {
            return parseQuestionBulkUpdateStatusPayload({
                action,
                status: previewStatus,
                totalTargets: previewTotalTargets,
                items: previewItems,
                sourceQuestionIds: previewSourceQuestionIds,
            });
        }

        if (action === QUESTION_BULK_DELETE_ACTION) {
            return parseQuestionBulkDeletePayload({
                action,
                topicNumber: previewTopicNumber,
                totalTargets: previewTotalTargets,
                items: previewItems,
                sourceQuestionIds: previewSourceQuestionIds,
            });
        }

        if (action === QUESTION_SYNC_EXAM_HISTORY_ACTION) {
            return parseQuestionSyncExamHistoryPayload({
                action,
                questionId: sanitizeId(payloadData?.questionId || changeRequest?.targetId),
                category: sanitizeId(payloadData?.category),
            });
        }

        return null;
    };
    const buildExamUsageMapByQuestionIds = async (questionIds = []) => {
        const usageMap = new Map();
        const normalizedIds = Array.from(
            new Set((Array.isArray(questionIds) ? questionIds : []).map((item) => sanitizeId(item)).filter(Boolean))
        );
        if (normalizedIds.length === 0) return usageMap;

        const ProductionExamModel = getProductionExamModel();
        const questionIdSet = new Set(normalizedIds);
        const exams = await ProductionExamModel.find(
            { 'questions.questionId': { $in: normalizedIds } },
            'name questions'
        ).lean();

        exams.forEach((exam) => {
            const examName = sanitizeId(exam?.name) || 'Không tên';
            const questions = Array.isArray(exam?.questions) ? exam.questions : [];
            questions.forEach((questionItem) => {
                const questionId = sanitizeId(questionItem?.questionId || questionItem?._id);
                if (!questionId || !questionIdSet.has(questionId)) return;
                if (!usageMap.has(questionId)) {
                    usageMap.set(questionId, []);
                }
                usageMap.get(questionId).push(examName);
            });
        });

        return usageMap;
    };

    const applyQuestionChange = async (changeRequest) => {
        const ProductionQuestionModel = getProductionQuestionModel();
        const rawPayload = sanitizePayloadObject(changeRequest.payload);
        const bulkPayloadOnRequest = changeRequest.operation === CHANGE_OPERATION.UPDATE
            ? (
                parseQuestionBulkUpdateTopicPayload(rawPayload)
                || parseBulkPayloadFromPreview(changeRequest, QUESTION_BULK_UPDATE_TOPIC_ACTION)
            )
            : null;
        const bulkStatusPayloadOnRequest = changeRequest.operation === CHANGE_OPERATION.UPDATE
            ? (
                parseQuestionBulkUpdateStatusPayload(rawPayload)
                || parseBulkPayloadFromPreview(changeRequest, QUESTION_BULK_UPDATE_STATUS_ACTION)
            )
            : null;
        const syncExamHistoryPayloadOnRequest = changeRequest.operation === CHANGE_OPERATION.UPDATE
            ? (
                parseQuestionSyncExamHistoryPayload(rawPayload)
                || parseBulkPayloadFromPreview(changeRequest, QUESTION_SYNC_EXAM_HISTORY_ACTION)
            )
            : null;
        const bulkDeletePayloadOnRequest = changeRequest.operation === CHANGE_OPERATION.DELETE
            ? (
                parseQuestionBulkDeletePayload(rawPayload)
                || parseBulkPayloadFromPreview(changeRequest, QUESTION_BULK_DELETE_ACTION)
            )
            : null;
        const normalizedTargetId = sanitizeId(changeRequest?.targetId);
        const isBulkTopicUpdateTarget = normalizedTargetId === QUESTION_BULK_UPDATE_TARGET_ID;
        const isBulkStatusUpdateTarget = normalizedTargetId === QUESTION_BULK_STATUS_UPDATE_TARGET_ID;
        const isBulkDeleteTarget = normalizedTargetId === QUESTION_BULK_DELETE_TARGET_ID;
        // Request cập nhật chuyên đề hàng loạt không bắt buộc category ở cấp request.
        const category = (
            changeRequest.operation === CHANGE_OPERATION.CREATE
            || (
                changeRequest.operation === CHANGE_OPERATION.UPDATE
                && !bulkPayloadOnRequest
                && !bulkStatusPayloadOnRequest
                && !syncExamHistoryPayloadOnRequest
                && !isBulkTopicUpdateTarget
                && !isBulkStatusUpdateTarget
            )
        )
            ? getQuestionCategory(changeRequest)
            : '';
        const requesterInfo = changeRequest.requestedBy || null;
        const testTargetId = getRequestTestTargetId(changeRequest);

        if (changeRequest.operation === CHANGE_OPERATION.UPDATE && syncExamHistoryPayloadOnRequest) {
            const productionTargetId = await resolveProductionTargetIdForApply(changeRequest);
            if (productionTargetId) {
                changeRequest.targetId = productionTargetId;
            }

            const questionDoc = await ProductionQuestionModel.findById(
                toObjectIdIfValid(productionTargetId),
                '_id content options explanation status'
            ).lean();
            if (!questionDoc) {
                const error = new Error('Không tìm thấy câu hỏi trên production để đồng bộ lịch sử thi.');
                error.status = 404;
                throw error;
            }

            const normalizedQuestionId = sanitizeId(questionDoc?._id);
            const questionIdCandidates = buildExamHistoryQuestionIdCandidates(normalizedQuestionId);
            const snapshot = buildQuestionSnapshotForExamHistory(questionDoc);
            const ProductionExamHistoryModel = getProductionExamHistoryModel();
            const baseFilter = { 'answers.questionId': { $in: questionIdCandidates } };

            const [historyDocCount, answerAgg, outdatedAgg] = await Promise.all([
                ProductionExamHistoryModel.countDocuments(baseFilter),
                ProductionExamHistoryModel.aggregate([
                    { $match: baseFilter },
                    { $unwind: '$answers' },
                    { $match: { 'answers.questionId': { $in: questionIdCandidates } } },
                    { $count: 'total' },
                ]),
                ProductionExamHistoryModel.aggregate([
                    { $match: baseFilter },
                    { $unwind: '$answers' },
                    { $match: { 'answers.questionId': { $in: questionIdCandidates } } },
                    {
                        $match: {
                            $expr: {
                                $or: [
                                    { $ne: ['$answers.questionSnapshot.content', snapshot.content] },
                                    { $ne: ['$answers.questionSnapshot.options', snapshot.options] },
                                    { $ne: ['$answers.questionSnapshot.explanation', snapshot.explanation] },
                                    { $ne: ['$answers.questionStatus', snapshot.questionStatus] },
                                ],
                            },
                        },
                    },
                    {
                        $group: {
                            _id: null,
                            answerCount: { $sum: 1 },
                            historyIds: { $addToSet: '$_id' },
                        },
                    },
                ]),
            ]);

            const matchedAnswers = Number(answerAgg?.[0]?.total || 0);
            const outdatedAnswers = Number(outdatedAgg?.[0]?.answerCount || 0);
            const outdatedHistoryDocs = Array.isArray(outdatedAgg?.[0]?.historyIds)
                ? outdatedAgg[0].historyIds.length
                : 0;
            let updatedHistoryDocs = 0;
            if (outdatedAnswers > 0) {
                const updateResult = await ProductionExamHistoryModel.updateMany(
                    baseFilter,
                    {
                        $set: {
                            'answers.$[answer].questionSnapshot.content': snapshot.content,
                            'answers.$[answer].questionSnapshot.options': snapshot.options,
                            'answers.$[answer].questionSnapshot.explanation': snapshot.explanation,
                            'answers.$[answer].questionStatus': snapshot.questionStatus,
                        },
                    },
                    {
                        arrayFilters: [
                            { 'answer.questionId': { $in: questionIdCandidates } },
                        ],
                    }
                );
                updatedHistoryDocs = Number(updateResult?.modifiedCount || 0);
            }

            return {
                action: QUESTION_SYNC_EXAM_HISTORY_ACTION,
                questionId: normalizedQuestionId,
                matchedHistoryDocs: historyDocCount,
                matchedAnswers,
                outdatedHistoryDocs,
                updatedHistoryDocs,
                updatedAnswers: outdatedAnswers,
                skippedAnswers: Math.max(matchedAnswers - outdatedAnswers, 0),
            };
        }

        const payload = normalizeQuestionPayloadForSave(rawPayload);
        const storedPayload = buildStoredQuestionPayloadWithMarkup({
            content: payload.content,
            explanation: payload.explanation,
            options: payload.options,
            annotations: payload.annotations,
        });

        if (changeRequest.operation === CHANGE_OPERATION.CREATE) {

            const duplicateDecision = await checkDuplicateQuestionOnProduction(
                ProductionQuestionModel,
                category,
                payload.content,
                payload.options,
                '',
                { ignoreInactiveStatus: true }
            );

            if (duplicateDecision.action !== DUPLICATE_ACTION.CREATE) {
                const targetObjectId = toObjectIdIfValid(duplicateDecision.targetId);
                const beforeUpdateDoc = await ProductionQuestionModel.findById(
                    targetObjectId,
                    '_id audioKey voiceUrl options._id options.key options.text options.audioKey options.voiceUrl'
                ).lean();
                if (!beforeUpdateDoc) {
                    const error = new Error('Không tìm thấy câu hỏi trên production để cập nhật.');
                    error.status = 404;
                    throw error;
                }

                // Request CREATE có thể chuyển thành UPDATE khi production đã có bản tương đương.
                // Khi đó cần giữ lại audio cũ giống nhánh UPDATE thông thường.
                const payloadForCreateAsUpdate = typeof mergeMissingQuestionAudioKeys === 'function'
                    ? mergeMissingQuestionAudioKeys(payload, beforeUpdateDoc, { extractS3KeyFromUrl })
                    : payload;
                const storedPayloadForCreateAsUpdate = buildStoredQuestionPayloadWithMarkup({
                    content: payloadForCreateAsUpdate.content,
                    explanation: payloadForCreateAsUpdate.explanation,
                    options: payloadForCreateAsUpdate.options,
                    annotations: payloadForCreateAsUpdate.annotations,
                });
                const updateData = {
                    ...payloadForCreateAsUpdate,
                    ...storedPayloadForCreateAsUpdate,
                    category,
                    ...(requesterInfo ? { lastEditedBy: requesterInfo } : {}),
                };
                delete updateData.id;
                delete updateData._id;

                const updatedDoc = await ProductionQuestionModel.findByIdAndUpdate(
                    targetObjectId,
                    updateData,
                    { returnDocument: 'after' }
                );
                if (!updatedDoc) {
                    const error = new Error('Không tìm thấy câu hỏi trên production để cập nhật.');
                    error.status = 404;
                    throw error;
                }
                await cleanupObsoleteQuestionAudioKeys({
                    beforeQuestion: beforeUpdateDoc,
                    afterQuestion: updatedDoc,
                    questionId: sanitizeId(updatedDoc?._id),
                });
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

        if (changeRequest.operation === CHANGE_OPERATION.UPDATE) {
            const bulkPayload = bulkPayloadOnRequest;
            const bulkStatusPayload = bulkStatusPayloadOnRequest;
            if (isBulkTopicUpdateTarget && !bulkPayload) {
                const error = new Error('Payload cập nhật chuyên đề hàng loạt không hợp lệ.');
                error.status = 400;
                throw error;
            }
            if (isBulkStatusUpdateTarget && !bulkStatusPayload) {
                const error = new Error('Payload cập nhật trạng thái hàng loạt không hợp lệ.');
                error.status = 400;
                throw error;
            }
            if (bulkPayload) {
                if (!Number.isInteger(bulkPayload.topicNumber) || bulkPayload.topicNumber < 1 || bulkPayload.topicNumber > 14) {
                    const error = new Error('Chuyên đề cần cập nhật phải nằm trong khoảng 1-14.');
                    error.status = 400;
                    throw error;
                }
                if (!bulkPayload.updates.length) {
                    const error = new Error('Danh sách câu hỏi cần cập nhật chuyên đề đang trống.');
                    error.status = 400;
                    throw error;
                }

                const sourceQuestionIds = bulkPayload.updates.map((item) => sanitizeId(item?.questionId)).filter(Boolean);
                const directMatchedDocs = await ProductionQuestionModel.find(
                    { _id: { $in: sourceQuestionIds } },
                    '_id'
                ).lean();
                const directMatchedIdSet = new Set(
                    directMatchedDocs.map((item) => sanitizeId(item?._id)).filter(Boolean)
                );

                const categorySet = new Set(
                    bulkPayload.updates.map((item) => sanitizeId(item?.category)).filter(Boolean)
                );
                const productionByCategoryFingerprint = new Map();
                if (categorySet.size > 0) {
                    const docs = await ProductionQuestionModel.find(
                        { category: { $in: Array.from(categorySet) } },
                        '_id category content'
                    ).lean();
                    const fingerprintMap = buildProductionFingerprintMap(docs);
                    fingerprintMap.forEach((ids, mapKey) => {
                        productionByCategoryFingerprint.set(mapKey, ids);
                    });
                }

                const resolvedProductionIdSet = new Set();
                const unresolvedQuestionIds = [];
                for (const item of bulkPayload.updates) {
                    const sourceQuestionId = sanitizeId(item?.questionId);
                    if (!sourceQuestionId) continue;

                    let resolvedProductionId = '';
                    if (directMatchedIdSet.has(sourceQuestionId)) {
                        resolvedProductionId = sourceQuestionId;
                    } else {
                        try {
                            resolvedProductionId = sanitizeId(
                                await resolveProductionTargetIdForApply({
                                    ...changeRequest,
                                    targetId: sourceQuestionId,
                                    staging: {
                                        ...(changeRequest?.staging || {}),
                                        testTargetId: sourceQuestionId,
                                    },
                                    payload: {
                                        category: sanitizeId(item?.category),
                                    },
                                })
                            );
                        } catch (error) {
                            resolvedProductionId = '';
                        }
                    }

                    if (!resolvedProductionId) {
                        resolvedProductionId = resolveSingleIdByFingerprint(
                            productionByCategoryFingerprint,
                            item?.category,
                            item?.contentFingerprint
                        );
                    }

                    if (!resolvedProductionId) {
                        unresolvedQuestionIds.push(sourceQuestionId);
                        continue;
                    }

                    resolvedProductionIdSet.add(resolvedProductionId);
                }

                const resolvedProductionIds = Array.from(resolvedProductionIdSet);
                if (!resolvedProductionIds.length) {
                    const error = new Error('Không tìm thấy câu hỏi tương ứng trên production để cập nhật chuyên đề hàng loạt.');
                    error.status = 404;
                    throw error;
                }

                const beforeDocs = await ProductionQuestionModel.find(
                    { _id: { $in: resolvedProductionIds } },
                    '_id topicNumber'
                ).lean();
                const changedIds = beforeDocs
                    .filter((item) => Number.parseInt(item?.topicNumber, 10) !== bulkPayload.topicNumber)
                    .map((item) => sanitizeId(item?._id))
                    .filter(Boolean);

                if (changedIds.length > 0) {
                    const updateSet = { topicNumber: bulkPayload.topicNumber };
                    if (requesterInfo) {
                        updateSet.lastEditedBy = requesterInfo;
                    }
                    await ProductionQuestionModel.updateMany(
                        { _id: { $in: changedIds } },
                        { $set: updateSet }
                    );
                }

                return {
                    action: bulkPayload.action,
                    topicNumber: bulkPayload.topicNumber,
                    totalTargets: bulkPayload.totalTargets || bulkPayload.updates.length,
                    resolvedTargets: resolvedProductionIds.length,
                    changedCount: changedIds.length,
                    skippedCount: Math.max(0, resolvedProductionIds.length - changedIds.length),
                    unresolvedQuestionIds,
                    changedQuestionIds: changedIds,
                };
            }

            if (bulkStatusPayload) {
                const allowedStatuses = new Set(['active', 'inactive', 'outDate']);
                if (!allowedStatuses.has(sanitizeId(bulkStatusPayload.status))) {
                    const error = new Error('Trạng thái cần cập nhật không hợp lệ.');
                    error.status = 400;
                    throw error;
                }
                if (!bulkStatusPayload.updates.length) {
                    const error = new Error('Danh sách câu hỏi cần cập nhật trạng thái đang trống.');
                    error.status = 400;
                    throw error;
                }

                const sourceQuestionIds = bulkStatusPayload.updates.map((item) => sanitizeId(item?.questionId)).filter(Boolean);
                const directMatchedDocs = await ProductionQuestionModel.find(
                    { _id: { $in: sourceQuestionIds } },
                    '_id'
                ).lean();
                const directMatchedIdSet = new Set(
                    directMatchedDocs.map((item) => sanitizeId(item?._id)).filter(Boolean)
                );

                const categorySet = new Set(
                    bulkStatusPayload.updates.map((item) => sanitizeId(item?.category)).filter(Boolean)
                );
                const productionByCategoryFingerprint = new Map();
                if (categorySet.size > 0) {
                    const docs = await ProductionQuestionModel.find(
                        { category: { $in: Array.from(categorySet) } },
                        '_id category content'
                    ).lean();
                    const fingerprintMap = buildProductionFingerprintMap(docs);
                    fingerprintMap.forEach((ids, mapKey) => {
                        productionByCategoryFingerprint.set(mapKey, ids);
                    });
                }

                const resolvedProductionIdSet = new Set();
                const unresolvedQuestionIds = [];
                for (const item of bulkStatusPayload.updates) {
                    const sourceQuestionId = sanitizeId(item?.questionId);
                    if (!sourceQuestionId) continue;

                    let resolvedProductionId = '';
                    if (directMatchedIdSet.has(sourceQuestionId)) {
                        resolvedProductionId = sourceQuestionId;
                    } else {
                        try {
                            resolvedProductionId = sanitizeId(
                                await resolveProductionTargetIdForApply({
                                    ...changeRequest,
                                    targetId: sourceQuestionId,
                                    staging: {
                                        ...(changeRequest?.staging || {}),
                                        testTargetId: sourceQuestionId,
                                    },
                                    payload: {
                                        category: sanitizeId(item?.category),
                                    },
                                })
                            );
                        } catch (error) {
                            resolvedProductionId = '';
                        }
                    }

                    if (!resolvedProductionId) {
                        resolvedProductionId = resolveSingleIdByFingerprint(
                            productionByCategoryFingerprint,
                            item?.category,
                            item?.contentFingerprint
                        );
                    }

                    if (!resolvedProductionId) {
                        unresolvedQuestionIds.push(sourceQuestionId);
                        continue;
                    }

                    resolvedProductionIdSet.add(resolvedProductionId);
                }

                const resolvedProductionIds = Array.from(resolvedProductionIdSet);
                if (!resolvedProductionIds.length) {
                    const error = new Error('Không tìm thấy câu hỏi tương ứng trên production để cập nhật trạng thái hàng loạt.');
                    error.status = 404;
                    throw error;
                }

                const beforeDocs = await ProductionQuestionModel.find(
                    { _id: { $in: resolvedProductionIds } },
                    '_id status'
                ).lean();
                const changedIds = beforeDocs
                    .filter((item) => sanitizeId(item?.status || 'active') !== bulkStatusPayload.status)
                    .map((item) => sanitizeId(item?._id))
                    .filter(Boolean);

                if (changedIds.length > 0) {
                    const updateSet = { status: bulkStatusPayload.status };
                    if (requesterInfo) {
                        updateSet.lastEditedBy = requesterInfo;
                    }
                    await ProductionQuestionModel.updateMany(
                        { _id: { $in: changedIds } },
                        { $set: updateSet }
                    );
                }

                return {
                    action: bulkStatusPayload.action,
                    status: bulkStatusPayload.status,
                    totalTargets: bulkStatusPayload.totalTargets || bulkStatusPayload.updates.length,
                    resolvedTargets: resolvedProductionIds.length,
                    changedCount: changedIds.length,
                    skippedCount: Math.max(0, resolvedProductionIds.length - changedIds.length),
                    unresolvedQuestionIds,
                    changedQuestionIds: changedIds,
                };
            }

            const productionTargetId = await resolveProductionTargetIdForApply(changeRequest);
            if (productionTargetId) {
                changeRequest.targetId = productionTargetId;
            }
            const targetObjectId = toObjectIdIfValid(productionTargetId);
            const beforeUpdateDoc = await ProductionQuestionModel.findById(
                targetObjectId,
                '_id audioKey voiceUrl options._id options.key options.text options.audioKey options.voiceUrl'
            ).lean();
            if (!beforeUpdateDoc) {
                const error = new Error('Không tìm thấy câu hỏi trên production để cập nhật.');
                error.status = 404;
                throw error;
            }

            // Giữ audio hiện có khi request duyệt cũ hoặc payload thiếu audioKey.
            const payloadForUpdate = typeof mergeMissingQuestionAudioKeys === 'function'
                ? mergeMissingQuestionAudioKeys(payload, beforeUpdateDoc, { extractS3KeyFromUrl })
                : payload;
            const storedPayloadForUpdate = buildStoredQuestionPayloadWithMarkup({
                content: payloadForUpdate.content,
                explanation: payloadForUpdate.explanation,
                options: payloadForUpdate.options,
                annotations: payloadForUpdate.annotations,
            });
            const duplicateDecision = await checkDuplicateQuestionOnProduction(
                ProductionQuestionModel,
                category,
                payloadForUpdate.content,
                payloadForUpdate.options,
                productionTargetId,
                { ignoreInactiveStatus: true }
            );
            if (duplicateDecision.action !== DUPLICATE_ACTION.CREATE) {
                const error = new Error('Câu hỏi trắc nghiệm đã tồn tại theo nội dung và đáp án.');
                error.status = 409;
                throw error;
            }

            const updateData = {
                ...payloadForUpdate,
                ...storedPayloadForUpdate,
                category,
                ...(requesterInfo ? { lastEditedBy: requesterInfo } : {}),
            };
            delete updateData.id;
            delete updateData._id;

            const updatedDoc = await ProductionQuestionModel.findByIdAndUpdate(
                targetObjectId,
                updateData,
                { returnDocument: 'after' }
            );

            if (!updatedDoc) {
                const error = new Error('Không tìm thấy câu hỏi trên production để cập nhật.');
                error.status = 404;
                throw error;
            }

            await cleanupObsoleteQuestionAudioKeys({
                beforeQuestion: beforeUpdateDoc,
                afterQuestion: updatedDoc,
                questionId: sanitizeId(updatedDoc?._id),
            });
            return { id: sanitizeId(updatedDoc._id) };
        }

        if (changeRequest.operation === CHANGE_OPERATION.DELETE) {
            if (isBulkDeleteTarget && !bulkDeletePayloadOnRequest) {
                const error = new Error('Payload xóa câu hỏi hàng loạt không hợp lệ.');
                error.status = 400;
                throw error;
            }
            if (bulkDeletePayloadOnRequest) {
                if (!bulkDeletePayloadOnRequest.deletes.length) {
                    const error = new Error('Danh sách câu hỏi cần xóa đang trống.');
                    error.status = 400;
                    throw error;
                }

                const sourceQuestionIds = bulkDeletePayloadOnRequest.deletes
                    .map((item) => sanitizeId(item?.questionId))
                    .filter(Boolean);
                const directMatchedDocs = await ProductionQuestionModel.find(
                    { _id: { $in: sourceQuestionIds } },
                    '_id'
                ).lean();
                const directMatchedIdSet = new Set(
                    directMatchedDocs.map((item) => sanitizeId(item?._id)).filter(Boolean)
                );

                const categorySet = new Set(
                    bulkDeletePayloadOnRequest.deletes.map((item) => sanitizeId(item?.category)).filter(Boolean)
                );
                const productionByCategoryFingerprint = new Map();
                if (categorySet.size > 0) {
                    const docs = await ProductionQuestionModel.find(
                        { category: { $in: Array.from(categorySet) } },
                        '_id category content'
                    ).lean();
                    const fingerprintMap = buildProductionFingerprintMap(docs);
                    fingerprintMap.forEach((ids, mapKey) => {
                        productionByCategoryFingerprint.set(mapKey, ids);
                    });
                }

                const resolvedProductionIdSet = new Set();
                const unresolvedQuestionIds = [];
                const resolvedPairs = [];
                for (const item of bulkDeletePayloadOnRequest.deletes) {
                    const sourceQuestionId = sanitizeId(item?.questionId);
                    if (!sourceQuestionId) continue;

                    let resolvedProductionId = '';
                    if (directMatchedIdSet.has(sourceQuestionId)) {
                        resolvedProductionId = sourceQuestionId;
                    } else {
                        try {
                            resolvedProductionId = sanitizeId(
                                await resolveProductionTargetIdForApply({
                                    ...changeRequest,
                                    targetId: sourceQuestionId,
                                    staging: {
                                        ...(changeRequest?.staging || {}),
                                        testTargetId: sourceQuestionId,
                                    },
                                    payload: {
                                        category: sanitizeId(item?.category),
                                    },
                                })
                            );
                        } catch (error) {
                            resolvedProductionId = '';
                        }
                    }

                    if (!resolvedProductionId) {
                        resolvedProductionId = resolveSingleIdByFingerprint(
                            productionByCategoryFingerprint,
                            item?.category,
                            item?.contentFingerprint
                        );
                    }

                    if (!resolvedProductionId) {
                        unresolvedQuestionIds.push(sourceQuestionId);
                        continue;
                    }

                    resolvedPairs.push({
                        sourceQuestionId,
                        productionQuestionId: resolvedProductionId,
                    });
                    resolvedProductionIdSet.add(resolvedProductionId);
                }

                const resolvedProductionIds = Array.from(resolvedProductionIdSet);
                if (!resolvedProductionIds.length) {
                    const error = new Error('Không tìm thấy câu hỏi tương ứng trên production để xóa hàng loạt.');
                    error.status = 404;
                    throw error;
                }

                // Bảo toàn quy tắc xóa thủ công: câu hỏi đã nằm trong bộ đề thì không được xóa.
                const examUsageMap = await buildExamUsageMapByQuestionIds(resolvedProductionIds);
                const resolvedDocs = await ProductionQuestionModel.find(
                    { _id: { $in: resolvedProductionIds } },
                    '_id topicNumber'
                ).lean();
                const resolvedDocMap = new Map(
                    resolvedDocs.map((item) => [sanitizeId(item?._id), item])
                );
                const topicMismatchProductionIdSet = new Set();
                const usedProductionIdSet = new Set();
                const deletableProductionIds = resolvedProductionIds.filter((id) => {
                    const doc = resolvedDocMap.get(id);
                    if (!doc) return false;

                    if (Number.isInteger(bulkDeletePayloadOnRequest.topicNumber)) {
                        const currentTopicNumber = Number.parseInt(doc?.topicNumber, 10);
                        if (currentTopicNumber !== bulkDeletePayloadOnRequest.topicNumber) {
                            topicMismatchProductionIdSet.add(id);
                            return false;
                        }
                    }
                    const usedInExams = examUsageMap.get(id) || [];
                    if (usedInExams.length > 0) {
                        usedProductionIdSet.add(id);
                        return false;
                    }
                    return true;
                });
                if (!deletableProductionIds.length) {
                    const error = new Error('Không thể xóa vì không có câu hỏi nào thỏa điều kiện xóa.');
                    error.status = 409;
                    throw error;
                }

                // Chụp dữ liệu audio trước khi xóa để dọn toàn bộ key liên quan trên S3.
                const beforeDeleteDocs = await ProductionQuestionModel.find(
                    { _id: { $in: deletableProductionIds } },
                    '_id audioKey voiceUrl options.audioKey options.voiceUrl'
                ).lean();
                const deletedIdSet = new Set(
                    beforeDeleteDocs.map((item) => sanitizeId(item?._id)).filter(Boolean)
                );

                await ProductionQuestionModel.deleteMany({ _id: { $in: deletableProductionIds } });
                // Dọn file audio mồ côi theo từng câu hỏi đã xóa.
                await Promise.allSettled(
                    beforeDeleteDocs.map((item) => cleanupObsoleteQuestionAudioKeys({
                        beforeQuestion: item,
                        afterQuestion: null,
                        questionId: sanitizeId(item?._id),
                    }))
                );

                const deletedQuestionIds = resolvedPairs
                    .filter((item) => deletedIdSet.has(item.productionQuestionId))
                    .map((item) => sanitizeId(item.sourceQuestionId))
                    .filter(Boolean);
                const usedQuestionIds = [];
                const outOfScopeQuestionIds = [];
                resolvedPairs.forEach((item) => {
                    if (usedProductionIdSet.has(item.productionQuestionId)) {
                        usedQuestionIds.push(sanitizeId(item.sourceQuestionId));
                        return;
                    }
                    if (topicMismatchProductionIdSet.has(item.productionQuestionId)) {
                        outOfScopeQuestionIds.push(sanitizeId(item.sourceQuestionId));
                    }
                });

                return {
                    action: QUESTION_BULK_DELETE_ACTION,
                    topicNumber: bulkDeletePayloadOnRequest.topicNumber,
                    totalTargets: bulkDeletePayloadOnRequest.totalTargets || bulkDeletePayloadOnRequest.deletes.length,
                    resolvedTargets: resolvedProductionIds.length,
                    deletedCount: deletedIdSet.size,
                    skippedCount: Math.max(0, resolvedProductionIds.length - deletedIdSet.size),
                    unresolvedQuestionIds,
                    deletedQuestionIds,
                    usedQuestionIds,
                    outOfScopeQuestionIds,
                };
            }

            // Luồng xóa vẫn cần resolve target production trước khi thao tác.
            const productionTargetId = await resolveProductionTargetIdForApply(changeRequest);
            if (productionTargetId) {
                changeRequest.targetId = productionTargetId;
            }

            const usageMap = await buildExamUsageMapByQuestionIds([productionTargetId]);
            if ((usageMap.get(productionTargetId) || []).length > 0) {
                const error = new Error('Không thể xóa vì câu hỏi đang được sử dụng trong bộ đề.');
                error.status = 409;
                throw error;
            }

            const targetObjectId = toObjectIdIfValid(productionTargetId);
            const beforeDeleteDoc = await ProductionQuestionModel.findById(
                targetObjectId,
                '_id audioKey voiceUrl options.audioKey options.voiceUrl'
            ).lean();
            const deletedDoc = await ProductionQuestionModel.findByIdAndDelete(targetObjectId);
            if (!deletedDoc) {
                const error = new Error('Không tìm thấy câu hỏi trên production để xóa.');
                error.status = 404;
                throw error;
            }

            await cleanupObsoleteQuestionAudioKeys({
                beforeQuestion: beforeDeleteDoc || deletedDoc,
                afterQuestion: null,
                questionId: sanitizeId(deletedDoc?._id),
            });
            return { id: sanitizeId(deletedDoc._id) };
        }

        const error = new Error('Loại thao tác câu hỏi không được hỗ trợ.');
        error.status = 400;
        throw error;
    };

    return { applyQuestionChange };
};

export default {
    createApprovalApplyQuestionService,
};
