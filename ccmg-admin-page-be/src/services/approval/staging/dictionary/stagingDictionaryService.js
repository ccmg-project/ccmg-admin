export const createApprovalStagingDictionaryService = (deps = {}) => {
    const {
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
        cleanupDictionaryReferencesByModels,
        mapDictionaryAutoAnnotateSnapshotItem,
    } = deps;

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

    // Ưu tiên bản ghi map đã có; nếu không có thì dò theo id trực tiếp và cuối cùng theo thuật ngữ.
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

        const updatedDoc = await DictionaryModel.findByIdAndUpdate(resolvedTestTargetId, updateData, { returnDocument: 'after' });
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

        // Đồng bộ lại chú thích nếu trạng thái bật/tắt thay đổi hoặc thuật ngữ đổi nội dung.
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
        // Loại id trùng để chỉ cập nhật một lần cho mỗi thuật ngữ.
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

        /**
         * Luồng staging của request duyệt cần ưu tiên phản hồi nhanh để không giữ job ở trạng thái chạy quá lâu.
         * Vì thao tác bật/tắt hàng loạt có thể chạm số lượng câu hỏi lớn, đồng bộ annotation toàn cục được dời sang bước apply production.
         * Snapshot dưới đây chỉ mô tả rõ là đã dời xử lý nặng, giúp màn hình duyệt hiển thị minh bạch nguyên nhân.
         */
        const autoAnnotationSync = {
            deferred: true,
            reason: 'Đồng bộ annotation hàng loạt được thực thi ở bước apply để tránh giữ job staging quá lâu.',
            dictionaryCount: changedIds.length,
            scannedQuestions: 0,
            updatedQuestions: 0,
            addedAnnotations: 0,
            removedAnnotations: 0,
        };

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

    return {
        stageCreateDictionary,
        stageUpdateDictionary,
        stageBulkUpdateDictionaryAutoAnnotate,
        stageDeleteDictionary,
    };
};
