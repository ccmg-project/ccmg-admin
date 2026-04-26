export const createApprovalApplyQuestionService = (deps = {}) => {
    const {
        CHANGE_OPERATION,
        getProductionQuestionModel,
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
        parseQuestionBulkUpdateTopicPayload,
        normalizeQuestionContent,
        decodeTextWithAnnotationMarkup,
    } = deps;

    const buildContentFingerprint = (value) => normalizeQuestionContent(value).toLowerCase();

    const applyQuestionChange = async (changeRequest) => {
        const ProductionQuestionModel = getProductionQuestionModel();
        const rawPayload = sanitizePayloadObject(changeRequest.payload);
        const bulkPayloadOnRequest = changeRequest.operation === CHANGE_OPERATION.UPDATE
            ? parseQuestionBulkUpdateTopicPayload(rawPayload)
            : null;
        // Request cập nhật chuyên đề hàng loạt không bắt buộc category ở cấp request.
        const category = (
            changeRequest.operation === CHANGE_OPERATION.CREATE
            || (changeRequest.operation === CHANGE_OPERATION.UPDATE && !bulkPayloadOnRequest)
        )
            ? getQuestionCategory(changeRequest)
            : '';
        const payload = normalizeQuestionPayloadForSave(rawPayload);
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
                    const error = new Error('Không tìm thấy câu hỏi trên production để cập nhật.');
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

        if (changeRequest.operation === CHANGE_OPERATION.UPDATE) {
            const bulkPayload = bulkPayloadOnRequest;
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
                    docs.forEach((item) => {
                        const categoryKey = sanitizeId(item?.category);
                        const fingerprint = buildContentFingerprint(
                            decodeTextWithAnnotationMarkup(item?.content || '').text
                        );
                        const id = sanitizeId(item?._id);
                        if (!categoryKey || !fingerprint || !id) return;
                        const mapKey = `${categoryKey}::${fingerprint}`;
                        if (!productionByCategoryFingerprint.has(mapKey)) {
                            productionByCategoryFingerprint.set(mapKey, id);
                        }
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
                        const fallbackKey = `${sanitizeId(item?.category)}::${sanitizeId(item?.contentFingerprint)}`;
                        resolvedProductionId = sanitizeId(productionByCategoryFingerprint.get(fallbackKey));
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

            const productionTargetId = await resolveProductionTargetIdForApply(changeRequest);
            if (productionTargetId) {
                changeRequest.targetId = productionTargetId;
            }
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
                const error = new Error('Không tìm thấy câu hỏi trên production để cập nhật.');
                error.status = 404;
                throw error;
            }

            return { id: sanitizeId(updatedDoc._id) };
        }

        if (changeRequest.operation === CHANGE_OPERATION.DELETE) {
            // Luồng xóa vẫn cần resolve target production trước khi thao tác.
            const productionTargetId = await resolveProductionTargetIdForApply(changeRequest);
            if (productionTargetId) {
                changeRequest.targetId = productionTargetId;
            }
            const deletedDoc = await ProductionQuestionModel.findByIdAndDelete(toObjectIdIfValid(productionTargetId));
            if (!deletedDoc) {
                const error = new Error('Không tìm thấy câu hỏi trên production để xóa.');
                error.status = 404;
                throw error;
            }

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
