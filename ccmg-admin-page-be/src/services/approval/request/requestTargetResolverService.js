export const createApprovalRequestTargetResolverService = (deps = {}) => {
    const {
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
    } = deps;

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

    // Resolve target production theo thứ tự ưu tiên để giảm sai lệch id giữa test và production.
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

        if (lookupTestTargetId && await existsById(productionModel, lookupTestTargetId)) {
            return lookupTestTargetId;
        }

        const fallbackTargetIdByTitle = await findProductionTargetIdByTitleFallback(
            requestDoc,
            productionModel
        );
        if (fallbackTargetIdByTitle) {
            return fallbackTargetIdByTitle;
        }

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

    return {
        existsById,
        getRequestDependencyState,
        ensureNoBlockingPreviousRequests,
        resolveProductionTargetIdForApply,
    };
};

export default {
    createApprovalRequestTargetResolverService,
};
