export const createApprovalApplyBannerService = (deps = {}) => {
    const {
        CHANGE_OPERATION,
        getProductionBannerModel,
        sanitizePayloadObject,
        sanitizeId,
        normalizeBannerTitle,
        normalizeBoolean,
        normalizeAnnouncementDate,
        ensureDateRangeValid,
        isDifferentDate,
        toObjectIdIfValid,
        getRequestTestTargetId,
        resolveProductionTargetIdForApply,
        checkDuplicateBannerTitleOnProduction,
    } = deps;

    const applyBannerChange = async (changeRequest) => {
        const ProductionBannerModel = getProductionBannerModel();
        const payload = sanitizePayloadObject(changeRequest.payload);
        const testTargetId = getRequestTestTargetId(changeRequest);

        if (changeRequest.operation === CHANGE_OPERATION.CREATE) {
            const title = normalizeBannerTitle(payload.title);
            const linkUrl = sanitizeId(payload.linkUrl).trim();
            const imageUrl = sanitizeId(payload.imageUrl).trim();

            if (!title) {
                const error = new Error('Tiêu đề banner không được để trống.');
                error.status = 400;
                throw error;
            }
            if (!linkUrl) {
                const error = new Error('Đường dẫn đích của banner là bắt buộc.');
                error.status = 400;
                throw error;
            }
            if (!imageUrl) {
                const error = new Error('Banner cần có hình ảnh hợp lệ.');
                error.status = 400;
                throw error;
            }

            const duplicated = await checkDuplicateBannerTitleOnProduction(ProductionBannerModel, title);
            if (duplicated) {
                const error = new Error('Tiêu đề banner đã tồn tại trên production.');
                error.status = 409;
                throw error;
            }

            const startDate = normalizeAnnouncementDate(payload.startDate, new Date());
            const endDate = normalizeAnnouncementDate(payload.endDate, null);
            ensureDateRangeValid(startDate, endDate, 'banner');

            const lastItem = await ProductionBannerModel.findOne().sort({ priority: -1 });
            const nextPriority = lastItem ? (lastItem.priority || 0) + 1 : 1;
            const parsedPriority = Number.parseInt(payload.priority, 10);
            const priority = Number.isInteger(parsedPriority) && parsedPriority > 0 ? parsedPriority : nextPriority;

            const createData = {
                title,
                description: sanitizeId(payload.description),
                imageUrl,
                linkUrl,
                isActive: normalizeBoolean(payload.isActive, true),
                priority,
                startDate,
                endDate,
                autoStartExecutedAt: null,
                autoEndExecutedAt: null,
            };

            const forcedId = toObjectIdIfValid(testTargetId);
            if (forcedId) {
                createData._id = forcedId;
                const existed = await ProductionBannerModel.findById(forcedId);
                if (existed) {
                    return { id: sanitizeId(existed._id) };
                }
            }

            const createdDoc = await ProductionBannerModel.create(createData);
            return { id: sanitizeId(createdDoc._id) };
        }

        const productionTargetId = await resolveProductionTargetIdForApply(changeRequest);
        if (productionTargetId) {
            changeRequest.targetId = productionTargetId;
        }

        if (changeRequest.operation === CHANGE_OPERATION.UPDATE) {
            const beforeDoc = await ProductionBannerModel.findById(toObjectIdIfValid(productionTargetId));
            if (!beforeDoc) {
                const error = new Error('Không tìm thấy banner trên production để cập nhật.');
                error.status = 404;
                throw error;
            }

            const updateData = {};
            if (Object.prototype.hasOwnProperty.call(payload, 'title')) {
                const title = normalizeBannerTitle(payload.title);
                if (!title) {
                    const error = new Error('Tiêu đề banner không được để trống.');
                    error.status = 400;
                    throw error;
                }
                const duplicated = await checkDuplicateBannerTitleOnProduction(
                    ProductionBannerModel,
                    title,
                    productionTargetId
                );
                if (duplicated) {
                    const error = new Error('Tiêu đề banner đã tồn tại trên production.');
                    error.status = 409;
                    throw error;
                }
                updateData.title = title;
            }

            if (Object.prototype.hasOwnProperty.call(payload, 'description')) {
                updateData.description = sanitizeId(payload.description);
            }
            if (Object.prototype.hasOwnProperty.call(payload, 'imageUrl')) {
                const imageUrl = sanitizeId(payload.imageUrl).trim();
                if (!imageUrl) {
                    const error = new Error('Banner cần có hình ảnh hợp lệ.');
                    error.status = 400;
                    throw error;
                }
                updateData.imageUrl = imageUrl;
            }
            if (Object.prototype.hasOwnProperty.call(payload, 'linkUrl')) {
                const linkUrl = sanitizeId(payload.linkUrl).trim();
                if (!linkUrl) {
                    const error = new Error('Đường dẫn đích của banner là bắt buộc.');
                    error.status = 400;
                    throw error;
                }
                updateData.linkUrl = linkUrl;
            }
            if (Object.prototype.hasOwnProperty.call(payload, 'isActive')) {
                updateData.isActive = normalizeBoolean(payload.isActive, Boolean(beforeDoc.isActive));
            }
            if (
                Object.prototype.hasOwnProperty.call(payload, 'status')
                && !Object.prototype.hasOwnProperty.call(payload, 'isActive')
            ) {
                updateData.isActive = sanitizeId(payload.status).toLowerCase() === 'active';
            }
            if (Object.prototype.hasOwnProperty.call(payload, 'priority')) {
                const parsedPriority = Number.parseInt(payload.priority, 10);
                if (!Number.isInteger(parsedPriority) || parsedPriority < 1) {
                    const error = new Error('Độ ưu tiên của banner phải là số nguyên lớn hơn hoặc bằng 1.');
                    error.status = 400;
                    throw error;
                }
                updateData.priority = parsedPriority;
            }

            const hasStartDate = Object.prototype.hasOwnProperty.call(payload, 'startDate');
            const hasEndDate = Object.prototype.hasOwnProperty.call(payload, 'endDate');
            if (hasStartDate) {
                updateData.startDate = normalizeAnnouncementDate(payload.startDate, beforeDoc.startDate || new Date());
            }
            if (hasEndDate) {
                updateData.endDate = normalizeAnnouncementDate(payload.endDate, null);
            }

            const nextStartDate = hasStartDate ? updateData.startDate : beforeDoc.startDate;
            const nextEndDate = hasEndDate ? updateData.endDate : beforeDoc.endDate;
            ensureDateRangeValid(nextStartDate, nextEndDate, 'banner');

            // Khi đổi mốc thời gian cần reset cờ tự động để cron áp dụng đúng lịch mới.
            if (hasStartDate && isDifferentDate(beforeDoc.startDate, updateData.startDate)) {
                updateData.autoStartExecutedAt = null;
            }
            if (hasEndDate && isDifferentDate(beforeDoc.endDate, updateData.endDate)) {
                updateData.autoEndExecutedAt = null;
            }

            const updatedDoc = await ProductionBannerModel.findByIdAndUpdate(
                toObjectIdIfValid(productionTargetId),
                updateData,
                { returnDocument: 'after' }
            );
            if (!updatedDoc) {
                const error = new Error('Không tìm thấy banner trên production để cập nhật.');
                error.status = 404;
                throw error;
            }

            return { id: sanitizeId(updatedDoc._id) };
        }

        if (changeRequest.operation === CHANGE_OPERATION.DELETE) {
            const deletedDoc = await ProductionBannerModel.findByIdAndDelete(toObjectIdIfValid(productionTargetId));
            if (!deletedDoc) {
                const error = new Error('Không tìm thấy banner trên production để xóa.');
                error.status = 404;
                throw error;
            }
            return { id: sanitizeId(deletedDoc._id) };
        }

        const error = new Error('Loại thao tác banner không được hỗ trợ.');
        error.status = 400;
        throw error;
    };

    return { applyBannerChange };
};

export default {
    createApprovalApplyBannerService,
};

