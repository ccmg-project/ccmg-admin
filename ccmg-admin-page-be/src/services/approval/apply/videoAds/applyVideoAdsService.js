export const createApprovalApplyVideoAdsService = (deps = {}) => {
    const {
        CHANGE_OPERATION,
        getProductionVideoAdModel,
        sanitizePayloadObject,
        sanitizeId,
        normalizeVideoAdTitle,
        normalizeBoolean,
        normalizeAnnouncementDate,
        ensureDateRangeValid,
        isDifferentDate,
        toObjectIdIfValid,
        getRequestTestTargetId,
        resolveProductionTargetIdForApply,
        checkDuplicateVideoAdTitleOnProduction,
    } = deps;

    const applyVideoAdChange = async (changeRequest) => {
        const ProductionVideoAdModel = getProductionVideoAdModel();
        const payload = sanitizePayloadObject(changeRequest.payload);
        const testTargetId = getRequestTestTargetId(changeRequest);

        if (changeRequest.operation === CHANGE_OPERATION.CREATE) {
            const title = normalizeVideoAdTitle(payload.title);
            const linkUrl = sanitizeId(payload.linkUrl).trim();
            const videoUrl = sanitizeId(payload.videoUrl).trim();

            if (!title) {
                const error = new Error('Tiêu đề video ads không được để trống.');
                error.status = 400;
                throw error;
            }
            if (!linkUrl) {
                const error = new Error('Đường dẫn đích của video ads là bắt buộc.');
                error.status = 400;
                throw error;
            }
            if (!videoUrl) {
                const error = new Error('Video ads cần có video hợp lệ.');
                error.status = 400;
                throw error;
            }

            const duplicated = await checkDuplicateVideoAdTitleOnProduction(ProductionVideoAdModel, title);
            if (duplicated) {
                const error = new Error('Tiêu đề video ads đã tồn tại trên production.');
                error.status = 409;
                throw error;
            }

            const startDate = normalizeAnnouncementDate(payload.startDate, new Date());
            const endDate = normalizeAnnouncementDate(payload.endDate, null);
            ensureDateRangeValid(startDate, endDate, 'video ads');

            const lastItem = await ProductionVideoAdModel.findOne().sort({ priority: -1 });
            const nextPriority = lastItem ? (lastItem.priority || 0) + 1 : 1;
            const parsedPriority = Number.parseInt(payload.priority, 10);
            const priority = Number.isInteger(parsedPriority) && parsedPriority > 0 ? parsedPriority : nextPriority;

            const createData = {
                title,
                description: sanitizeId(payload.description),
                videoUrl,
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
                const existed = await ProductionVideoAdModel.findById(forcedId);
                if (existed) {
                    return { id: sanitizeId(existed._id) };
                }
            }

            const createdDoc = await ProductionVideoAdModel.create(createData);
            return { id: sanitizeId(createdDoc._id) };
        }

        const productionTargetId = await resolveProductionTargetIdForApply(changeRequest);
        if (productionTargetId) {
            changeRequest.targetId = productionTargetId;
        }

        if (changeRequest.operation === CHANGE_OPERATION.UPDATE) {
            const beforeDoc = await ProductionVideoAdModel.findById(toObjectIdIfValid(productionTargetId));
            if (!beforeDoc) {
                const error = new Error('Không tìm thấy video ads trên production để cập nhật.');
                error.status = 404;
                throw error;
            }

            const updateData = {};
            if (Object.prototype.hasOwnProperty.call(payload, 'title')) {
                const title = normalizeVideoAdTitle(payload.title);
                if (!title) {
                    const error = new Error('Tiêu đề video ads không được để trống.');
                    error.status = 400;
                    throw error;
                }
                const duplicated = await checkDuplicateVideoAdTitleOnProduction(
                    ProductionVideoAdModel,
                    title,
                    productionTargetId
                );
                if (duplicated) {
                    const error = new Error('Tiêu đề video ads đã tồn tại trên production.');
                    error.status = 409;
                    throw error;
                }
                updateData.title = title;
            }

            if (Object.prototype.hasOwnProperty.call(payload, 'description')) {
                updateData.description = sanitizeId(payload.description);
            }
            if (Object.prototype.hasOwnProperty.call(payload, 'videoUrl')) {
                const videoUrl = sanitizeId(payload.videoUrl).trim();
                if (!videoUrl) {
                    const error = new Error('Video ads cần có video hợp lệ.');
                    error.status = 400;
                    throw error;
                }
                updateData.videoUrl = videoUrl;
            }
            if (Object.prototype.hasOwnProperty.call(payload, 'linkUrl')) {
                const linkUrl = sanitizeId(payload.linkUrl).trim();
                if (!linkUrl) {
                    const error = new Error('Đường dẫn đích của video ads là bắt buộc.');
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
                    const error = new Error('Độ ưu tiên của video ads phải là số nguyên lớn hơn hoặc bằng 1.');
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
            ensureDateRangeValid(nextStartDate, nextEndDate, 'video ads');

            // Khi đổi mốc thời gian cần reset cờ tự động để cron áp dụng đúng lịch mới.
            if (hasStartDate && isDifferentDate(beforeDoc.startDate, updateData.startDate)) {
                updateData.autoStartExecutedAt = null;
            }
            if (hasEndDate && isDifferentDate(beforeDoc.endDate, updateData.endDate)) {
                updateData.autoEndExecutedAt = null;
            }

            const updatedDoc = await ProductionVideoAdModel.findByIdAndUpdate(
                toObjectIdIfValid(productionTargetId),
                updateData,
                { returnDocument: 'after' }
            );
            if (!updatedDoc) {
                const error = new Error('Không tìm thấy video ads trên production để cập nhật.');
                error.status = 404;
                throw error;
            }

            return { id: sanitizeId(updatedDoc._id) };
        }

        if (changeRequest.operation === CHANGE_OPERATION.DELETE) {
            const deletedDoc = await ProductionVideoAdModel.findByIdAndDelete(toObjectIdIfValid(productionTargetId));
            if (!deletedDoc) {
                const error = new Error('Không tìm thấy video ads trên production để xóa.');
                error.status = 404;
                throw error;
            }
            return { id: sanitizeId(deletedDoc._id) };
        }

        const error = new Error('Loại thao tác video ads không được hỗ trợ.');
        error.status = 400;
        throw error;
    };

    return { applyVideoAdChange };
};

export default {
    createApprovalApplyVideoAdsService,
};

