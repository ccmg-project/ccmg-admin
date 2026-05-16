const VIDEO_AD_STATUS_VALUES = new Set(['active', 'inactive']);
const VIDEO_AD_POSITION_VALUES = new Set(['HOME', 'COURSE_HUB', 'EXAM_HUB', 'POPUP']);

const normalizeVideoAdStatus = (value, fallback = 'active') => {
    const normalizedValue = String(value || '').trim().toLowerCase();
    if (VIDEO_AD_STATUS_VALUES.has(normalizedValue)) return normalizedValue;
    return fallback;
};

const normalizeVideoAdOrder = (value, fallback = 0) => {
    const parsedValue = Number.parseInt(value, 10);
    if (Number.isInteger(parsedValue) && parsedValue >= 0) return parsedValue;
    return fallback;
};

const normalizeVideoAdPosition = (value, fallback = 'HOME') => {
    const normalizedValue = String(value || '').trim().toUpperCase();
    if (VIDEO_AD_POSITION_VALUES.has(normalizedValue)) return normalizedValue;
    return fallback;
};

export const createApprovalApplyVideoAdsService = (deps = {}) => {
    const {
        CHANGE_OPERATION,
        getProductionVideoAdModel,
        sanitizePayloadObject,
        sanitizeId,
        normalizeVideoAdTitle,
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

            const lastItem = await ProductionVideoAdModel.findOne({}, { order: 1 })
                .sort({ order: -1, createdAt: -1 })
                .lean();
            const nextOrder = normalizeVideoAdOrder(lastItem?.order, 0) + 1;
            const status = normalizeVideoAdStatus(payload.status, 'active');
            const order = normalizeVideoAdOrder(payload?.order, nextOrder);
            const position = normalizeVideoAdPosition(payload.position, 'HOME');

            const createData = {
                title,
                description: sanitizeId(payload.description),
                videoUrl,
                linkUrl,
                status,
                order,
                position,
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
                const normalizedVideoUrl = sanitizeId(payload.videoUrl).trim();
                if (!normalizedVideoUrl) {
                    const error = new Error('Video ads cần có video hợp lệ.');
                    error.status = 400;
                    throw error;
                }
                updateData.videoUrl = normalizedVideoUrl;
            }
            if (Object.prototype.hasOwnProperty.call(payload, 'linkUrl')) {
                const normalizedLinkUrl = sanitizeId(payload.linkUrl).trim();
                if (!normalizedLinkUrl) {
                    const error = new Error('Đường dẫn đích của video ads là bắt buộc.');
                    error.status = 400;
                    throw error;
                }
                updateData.linkUrl = normalizedLinkUrl;
            }

            if (Object.prototype.hasOwnProperty.call(payload, 'status')) {
                const status = normalizeVideoAdStatus(payload.status, '');
                if (!status) {
                    const error = new Error('Trạng thái video ads không hợp lệ.');
                    error.status = 400;
                    throw error;
                }
                updateData.status = status;
            }

            if (Object.prototype.hasOwnProperty.call(payload, 'order')) {
                const parsedOrder = normalizeVideoAdOrder(payload.order, null);
                if (parsedOrder === null) {
                    const error = new Error('Thứ tự hiển thị của video ads phải là số nguyên lớn hơn hoặc bằng 0.');
                    error.status = 400;
                    throw error;
                }
                updateData.order = parsedOrder;
            }

            if (Object.prototype.hasOwnProperty.call(payload, 'position')) {
                const position = normalizeVideoAdPosition(payload.position, '');
                if (!position) {
                    const error = new Error('Vị trí video ads không hợp lệ.');
                    error.status = 400;
                    throw error;
                }
                updateData.position = position;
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
