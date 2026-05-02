// Nhóm xử lý apply cho bộ đề được tách riêng để cô lập logic ánh xạ và kiểm tra trùng tên.
export const createApprovalApplyExamService = (deps = {}) => {
    const {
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
    } = deps;

    const EXAM_STATUS_VALUES = new Set(['active', 'inactive', 'outDate']);

    const parseExamStatus = (value, fallback = 'active') => {
        const normalized = sanitizeId(value);
        if (!normalized) return sanitizeId(fallback);
        if (!EXAM_STATUS_VALUES.has(normalized)) return '';
        return normalized;
    };

    const buildExamNameFingerprint = (value) => normalizeQuestionContent(value || '').toLowerCase();
    const buildProductionExamFingerprintMap = (docs = []) => {
        const candidateMap = new Map();
        docs.forEach((item) => {
            const categoryKey = sanitizeId(item?.category);
            const typeKey = normalizeExamType(item?.type, 'multiple-choice');
            const fingerprint = buildExamNameFingerprint(item?.name || '');
            const id = sanitizeId(item?._id);
            if (!categoryKey || !typeKey || !fingerprint || !id) return;

            const mapKey = `${categoryKey}::${typeKey}::${fingerprint}`;
            if (!candidateMap.has(mapKey)) {
                candidateMap.set(mapKey, []);
            }
            candidateMap.get(mapKey).push(id);
        });
        return candidateMap;
    };
    const resolveSingleExamIdByFingerprint = (candidateMap, category, type, nameFingerprint) => {
        const mapKey = `${sanitizeId(category)}::${normalizeExamType(type, 'multiple-choice')}::${sanitizeId(nameFingerprint)}`;
        const candidates = Array.isArray(candidateMap?.get(mapKey)) ? candidateMap.get(mapKey) : [];
        // Chỉ fallback khi map ra đúng 1 bản ghi để tránh map nhầm dữ liệu.
        if (candidates.length !== 1) return '';
        return sanitizeId(candidates[0]);
    };

    const applyExamChange = async (changeRequest) => {
        const ProductionExamModel = getProductionExamModel();
        const payload = sanitizePayloadObject(changeRequest.payload);
        const testTargetId = getRequestTestTargetId(changeRequest);
        const bulkStatusPayloadOnRequest = changeRequest.operation === CHANGE_OPERATION.UPDATE
            ? parseExamBulkUpdateStatusPayload(payload)
            : null;

        if (changeRequest.operation === CHANGE_OPERATION.CREATE) {
            const category = sanitizeId(changeRequest.category || payload.category);
            const examType = normalizeExamType(payload.type, 'multiple-choice');
            const examName = normalizeExamName(payload.name);
            const examTime = normalizeExamTime(payload.time, 7200);
            const examStatus = parseExamStatus(payload?.status, 'active');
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
            if (!examStatus) {
                const error = new Error('Trạng thái bộ đề không hợp lệ.');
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
                status: examStatus,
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

        const shouldResolveSingleTarget = !(
            changeRequest.operation === CHANGE_OPERATION.UPDATE
            && bulkStatusPayloadOnRequest
        );
        let productionTargetId = '';
        if (shouldResolveSingleTarget) {
            productionTargetId = await resolveProductionTargetIdForApply(changeRequest);
            if (productionTargetId) {
                changeRequest.targetId = productionTargetId;
            }
        }

        if (changeRequest.operation === CHANGE_OPERATION.UPDATE) {
            if (bulkStatusPayloadOnRequest) {
                if (!EXAM_STATUS_VALUES.has(sanitizeId(bulkStatusPayloadOnRequest.status))) {
                    const error = new Error('Trạng thái cần cập nhật không hợp lệ.');
                    error.status = 400;
                    throw error;
                }
                if (!bulkStatusPayloadOnRequest.updates.length) {
                    const error = new Error('Danh sách bộ đề cần cập nhật trạng thái đang trống.');
                    error.status = 400;
                    throw error;
                }

                const sourceExamIds = bulkStatusPayloadOnRequest.updates
                    .map((item) => sanitizeId(item?.examId))
                    .filter(Boolean);
                const directMatchedDocs = await ProductionExamModel.find(
                    { _id: { $in: sourceExamIds } },
                    '_id'
                ).lean();
                const directMatchedIdSet = new Set(
                    directMatchedDocs.map((item) => sanitizeId(item?._id)).filter(Boolean)
                );

                const categorySet = new Set(
                    bulkStatusPayloadOnRequest.updates.map((item) => sanitizeId(item?.category)).filter(Boolean)
                );
                const typeSet = new Set(
                    bulkStatusPayloadOnRequest.updates
                        .map((item) => normalizeExamType(item?.type, 'multiple-choice'))
                        .filter(Boolean)
                );
                const productionByFingerprint = new Map();
                if (categorySet.size > 0) {
                    const docs = await ProductionExamModel.find(
                        {
                            category: { $in: Array.from(categorySet) },
                            type: { $in: Array.from(typeSet.size > 0 ? typeSet : new Set(['multiple-choice', 'essay'])) },
                        },
                        '_id name category type'
                    ).lean();
                    const fingerprintMap = buildProductionExamFingerprintMap(docs);
                    fingerprintMap.forEach((ids, mapKey) => {
                        productionByFingerprint.set(mapKey, ids);
                    });
                }

                const resolvedProductionIdSet = new Set();
                const unresolvedExamIds = [];
                for (const item of bulkStatusPayloadOnRequest.updates) {
                    const sourceExamId = sanitizeId(item?.examId);
                    if (!sourceExamId) continue;

                    let resolvedProductionId = '';
                    if (directMatchedIdSet.has(sourceExamId)) {
                        resolvedProductionId = sourceExamId;
                    } else {
                        try {
                            resolvedProductionId = sanitizeId(
                                await resolveProductionTargetIdForApply({
                                    ...changeRequest,
                                    targetId: sourceExamId,
                                    staging: {
                                        ...(changeRequest?.staging || {}),
                                        testTargetId: sourceExamId,
                                    },
                                    payload: {
                                        category: sanitizeId(item?.category),
                                        type: normalizeExamType(item?.type, 'multiple-choice'),
                                        name: sanitizeId(item?.name),
                                    },
                                })
                            );
                        } catch (error) {
                            resolvedProductionId = '';
                        }
                    }

                    if (!resolvedProductionId) {
                        resolvedProductionId = resolveSingleExamIdByFingerprint(
                            productionByFingerprint,
                            item?.category,
                            item?.type,
                            item?.nameFingerprint
                        );
                    }

                    if (!resolvedProductionId) {
                        unresolvedExamIds.push(sourceExamId);
                        continue;
                    }
                    resolvedProductionIdSet.add(resolvedProductionId);
                }

                const resolvedProductionIds = Array.from(resolvedProductionIdSet);
                if (!resolvedProductionIds.length) {
                    const error = new Error('Không tìm thấy bộ đề tương ứng trên production để cập nhật trạng thái hàng loạt.');
                    error.status = 404;
                    throw error;
                }

                const beforeDocs = await ProductionExamModel.find(
                    { _id: { $in: resolvedProductionIds } },
                    '_id status'
                ).lean();
                const changedIds = beforeDocs
                    .filter((item) => sanitizeId(item?.status || 'active') !== bulkStatusPayloadOnRequest.status)
                    .map((item) => sanitizeId(item?._id))
                    .filter(Boolean);

                if (changedIds.length > 0) {
                    await ProductionExamModel.updateMany(
                        { _id: { $in: changedIds } },
                        { $set: { status: bulkStatusPayloadOnRequest.status } }
                    );
                }

                return {
                    action: bulkStatusPayloadOnRequest.action || EXAM_BULK_UPDATE_STATUS_ACTION,
                    status: bulkStatusPayloadOnRequest.status,
                    totalTargets: bulkStatusPayloadOnRequest.totalTargets || bulkStatusPayloadOnRequest.updates.length,
                    resolvedTargets: resolvedProductionIds.length,
                    changedCount: changedIds.length,
                    skippedCount: Math.max(0, resolvedProductionIds.length - changedIds.length),
                    unresolvedExamIds,
                    changedExamIds: changedIds,
                };
            }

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
            const hasStatusInput = !(payload?.status === null || payload?.status === undefined || payload?.status === '');
            const nextStatus = hasStatusInput
                ? parseExamStatus(payload?.status, '')
                : parseExamStatus(beforeDoc?.status, 'active');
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
            if (!nextStatus) {
                const error = new Error('Trạng thái bộ đề không hợp lệ.');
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
                        status: nextStatus,
                        questions: mappedQuestions,
                    },
                },
                { returnDocument: 'after' }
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

    return {
        applyExamChange,
    };
};

export default {
    createApprovalApplyExamService,
};
