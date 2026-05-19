// Nhóm xử lý apply cho từ điển được đóng gói theo factory để tái sử dụng phụ thuộc từ service điều phối.
export const createApprovalApplyDictionaryService = (deps = {}) => {
    const {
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
    } = deps;

    const deferredBulkAutoAnnotateBuffer = new Map();
    let isDeferredBulkAutoAnnotateRunning = false;

    const normalizeDeferredBulkDictionaryItems = (items = []) => (
        (Array.isArray(items) ? items : [])
            .map((item) => ({
                dictionaryId: sanitizeId(item?.dictionaryId),
                term: String(item?.term || '').trim(),
                enabled: Boolean(item?.enabled),
            }))
            .filter((item) => item.dictionaryId && item.term)
    );

    /**
     * Gom nhiều request bật/tắt chú thích hàng loạt để đồng bộ theo lô nền.
     * Mục tiêu là giảm thời gian chờ của luồng duyệt tất cả request.
     */
    const queueDeferredBulkAutoAnnotateSync = ({
        dictionaries = [],
        requestId = '',
    } = {}) => {
        const normalizedItems = normalizeDeferredBulkDictionaryItems(dictionaries);
        normalizedItems.forEach((item) => {
            deferredBulkAutoAnnotateBuffer.set(item.dictionaryId, item);
        });

        const hasPendingItems = deferredBulkAutoAnnotateBuffer.size > 0;
        if (!hasPendingItems) {
            return {
                deferred: true,
                queued: false,
                reason: 'Không có thuật ngữ hợp lệ để đồng bộ chú thích.',
                dictionaryCount: 0,
                pendingDictionaryCount: 0,
            };
        }

        if (!isDeferredBulkAutoAnnotateRunning) {
            setImmediate(async () => {
                if (isDeferredBulkAutoAnnotateRunning) return;
                isDeferredBulkAutoAnnotateRunning = true;
                try {
                    while (deferredBulkAutoAnnotateBuffer.size > 0) {
                        const currentBatch = Array.from(deferredBulkAutoAnnotateBuffer.values());
                        deferredBulkAutoAnnotateBuffer.clear();

                        try {
                            await syncBulkDictionaryAutoAnnotationForQuestions({
                                questionModel: getProductionQuestionModel(),
                                dictionaries: currentBatch,
                            });
                        } catch (error) {
                            // Không làm fail request đã duyệt; ghi log để theo dõi vận hành.
                            console.error(
                                `[approval][dictionary][bulk-auto-annotate] Đồng bộ nền thất bại (request ${sanitizeId(requestId) || 'n/a'}): ${error?.message || 'Unknown error'}`
                            );
                        }
                    }
                } finally {
                    isDeferredBulkAutoAnnotateRunning = false;
                    if (deferredBulkAutoAnnotateBuffer.size > 0) {
                        setImmediate(() => {
                            queueDeferredBulkAutoAnnotateSync({
                                dictionaries: [],
                                requestId,
                            });
                        });
                    }
                }
            });
        }

        return {
            deferred: true,
            queued: true,
            reason: 'Đồng bộ chú thích hàng loạt chạy nền sau khi duyệt request.',
            dictionaryCount: normalizedItems.length,
            pendingDictionaryCount: deferredBulkAutoAnnotateBuffer.size,
        };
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
                autoAnnotationSync = queueDeferredBulkAutoAnnotateSync({
                    requestId: sanitizeId(changeRequest?.requestId),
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
            { returnDocument: 'after' }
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



    return {
        applyDictionaryChange,
    };
};

export default {
    createApprovalApplyDictionaryService,
};
