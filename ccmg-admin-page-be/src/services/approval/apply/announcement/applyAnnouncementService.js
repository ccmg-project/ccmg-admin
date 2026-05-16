const ANNOUNCEMENT_STATUS_VALUES = new Set(['active', 'inactive']);

const normalizeAnnouncementStatus = (value, fallback = 'active') => {
    const normalizedValue = String(value || '').trim().toLowerCase();
    if (ANNOUNCEMENT_STATUS_VALUES.has(normalizedValue)) return normalizedValue;
    return fallback;
};

const normalizeAnnouncementOrder = (value, fallback = 0) => {
    const parsedValue = Number.parseInt(value, 10);
    if (Number.isInteger(parsedValue) && parsedValue >= 0) return parsedValue;
    return fallback;
};

export const createApprovalApplyAnnouncementService = (deps = {}) => {
    const {
        CHANGE_OPERATION,
        getProductionAnnouncementModel,
        sanitizePayloadObject,
        sanitizeId,
        sanitizeText,
        normalizeAnnouncementDate,
        normalizeAnnouncementOrders,
        isDifferentDate,
        toObjectIdIfValid,
        getRequestTestTargetId,
        resolveProductionTargetIdForApply,
        normalizeAnnouncementOrderUpdates,
        checkDuplicateAnnouncementTitleOnProduction,
    } = deps;

    const applyAnnouncementChange = async (changeRequest) => {
        const ProductionAnnouncementModel = getProductionAnnouncementModel();
        const payload = sanitizePayloadObject(changeRequest.payload);
        const testTargetId = getRequestTestTargetId(changeRequest);
        const reorderUpdates = normalizeAnnouncementOrderUpdates(payload.orderUpdates);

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

            const lastItem = await ProductionAnnouncementModel.findOne({}, { order: 1 })
                .sort({ order: -1, createdAt: -1 })
                .lean();
            const nextOrder = normalizeAnnouncementOrder(lastItem?.order, 0) + 1;
            const createData = {
                title: normalizedTitle,
                targetUrl: normalizedTargetUrl,
                type: sanitizeText(payload.type) || 'info',
                status: normalizeAnnouncementStatus(payload?.status, 'active'),
                order: normalizeAnnouncementOrder(payload.order, nextOrder),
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
            const normalizedResult = await normalizeAnnouncementOrders(ProductionAnnouncementModel);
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
            // Luồng cập nhật thứ tự hiển thị chạy theo lô nên không dùng targetId đơn lẻ.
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
                            update: { $set: { order: reorderItem.order } },
                        },
                    });
                }

                if (bulkOps.length > 0) {
                    await ProductionAnnouncementModel.bulkWrite(bulkOps, { ordered: false });
                }

                const normalizedResult = await normalizeAnnouncementOrders(ProductionAnnouncementModel);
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
            if (Object.prototype.hasOwnProperty.call(payload, 'status')) {
                const status = normalizeAnnouncementStatus(payload.status, '');
                if (!status) {
                    const error = new Error('Trạng thái thông báo không hợp lệ.');
                    error.status = 400;
                    throw error;
                }
                updateData.status = status;
            }
            if (Object.prototype.hasOwnProperty.call(payload, 'order')) {
                updateData.order = normalizeAnnouncementOrder(payload.order, 0);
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

            const normalizedResult = await normalizeAnnouncementOrders(ProductionAnnouncementModel);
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
            const normalizedResult = await normalizeAnnouncementOrders(ProductionAnnouncementModel);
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
