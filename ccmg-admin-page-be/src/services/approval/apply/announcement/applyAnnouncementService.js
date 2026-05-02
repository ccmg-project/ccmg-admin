export const createApprovalApplyAnnouncementService = (deps = {}) => {
    const {
        CHANGE_OPERATION,
        getProductionAnnouncementModel,
        sanitizePayloadObject,
        sanitizeId,
        sanitizeText,
        normalizeBoolean,
        normalizeAnnouncementDate,
        normalizeAnnouncementPriorities,
        isDifferentDate,
        toObjectIdIfValid,
        getRequestTestTargetId,
        resolveProductionTargetIdForApply,
        normalizeAnnouncementPriorityUpdates,
        checkDuplicateAnnouncementTitleOnProduction,
    } = deps;

    const applyAnnouncementChange = async (changeRequest) => {
        const ProductionAnnouncementModel = getProductionAnnouncementModel();
        const payload = sanitizePayloadObject(changeRequest.payload);
        const testTargetId = getRequestTestTargetId(changeRequest);
        const reorderUpdates = normalizeAnnouncementPriorityUpdates(payload.priorityUpdates);

        if (changeRequest.operation === CHANGE_OPERATION.CREATE) {
            const normalizedTitle = sanitizeText(payload.title).replace(/\s+/g, ' ');
            const normalizedTargetUrl = sanitizeText(payload.targetUrl);
            if (!normalizedTitle || !normalizedTargetUrl) {
                const error = new Error('Thiếu dữ liệu bắt buộc để tạo thông báo trên production.');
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
            // Luồng cập nhật thứ tự ưu tiên chạy theo lô nên không dùng targetId đơn lẻ.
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
                        const error = new Error('Không xác định được id production cho yêu cầu sắp xếp thông báo.');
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
                const error = new Error('Không tìm thấy thông báo trên production để cập nhật.');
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

            // Khi mốc thời gian thay đổi cần reset cờ đã chạy tự động để cron xử lý lại.
            if (
                Object.prototype.hasOwnProperty.call(updateData, 'startDate')
                && isDifferentDate(beforeDoc.startDate, updateData.startDate)
            ) {
                updateData.autoStartExecutedAt = null;
            }
            if (
                Object.prototype.hasOwnProperty.call(updateData, 'endDate')
                && isDifferentDate(beforeDoc.endDate, updateData.endDate)
            ) {
                updateData.autoEndExecutedAt = null;
            }

            const updatedDoc = await ProductionAnnouncementModel.findByIdAndUpdate(
                toObjectIdIfValid(productionTargetId),
                updateData,
                { returnDocument: 'after' }
            );
            if (!updatedDoc) {
                const error = new Error('Không tìm thấy thông báo trên production để cập nhật.');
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
                const error = new Error('Không tìm thấy thông báo trên production để xóa.');
                error.status = 404;
                throw error;
            }
            const normalizedResult = await normalizeAnnouncementPriorities(ProductionAnnouncementModel);
            return {
                id: sanitizeId(deletedDoc._id),
                normalizedCount: normalizedResult.normalizedCount,
            };
        }

        const error = new Error('Loại thao tác thông báo không được hỗ trợ.');
        error.status = 400;
        throw error;
    };

    return { applyAnnouncementChange };
};

export default {
    createApprovalApplyAnnouncementService,
};

