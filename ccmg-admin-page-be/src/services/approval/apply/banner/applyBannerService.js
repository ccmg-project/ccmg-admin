const BANNER_STATUS_VALUES = new Set(['active', 'inactive']);
const BANNER_POSITION_VALUES = new Set(['HOME', 'COURSE_HUB', 'EXAM_HUB', 'POPUP']);

const normalizeBannerStatus = (value, fallback = 'active') => {
    const normalizedValue = String(value || '').trim().toLowerCase();
    if (BANNER_STATUS_VALUES.has(normalizedValue)) return normalizedValue;
    return fallback;
};

const normalizeBannerOrder = (value, fallback = 0) => {
    const parsedValue = Number.parseInt(value, 10);
    if (Number.isInteger(parsedValue) && parsedValue >= 0) return parsedValue;
    return fallback;
};

const normalizeBannerPosition = (value, fallback = 'HOME') => {
    const normalizedValue = String(value || '').trim().toUpperCase();
    if (BANNER_POSITION_VALUES.has(normalizedValue)) return normalizedValue;
    return fallback;
};

export const createApprovalApplyBannerService = (deps = {}) => {
    const {
        CHANGE_OPERATION,
        getProductionBannerModel,
        sanitizePayloadObject,
        sanitizeId,
        normalizeBannerTitle,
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

            const lastItem = await ProductionBannerModel.findOne({}, { order: 1 })
                .sort({ order: -1, createdAt: -1 })
                .lean();
            const nextOrder = normalizeBannerOrder(lastItem?.order, 0) + 1;
            const status = normalizeBannerStatus(payload.status, 'active');
            const order = normalizeBannerOrder(payload?.order, nextOrder);
            const position = normalizeBannerPosition(payload.position, 'HOME');

            const createData = {
                title,
                description: sanitizeId(payload.description),
                imageUrl,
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

            if (Object.prototype.hasOwnProperty.call(payload, 'status')) {
                const status = normalizeBannerStatus(payload.status, '');
                if (!status) {
                    const error = new Error('Trạng thái banner không hợp lệ.');
                    error.status = 400;
                    throw error;
                }
                updateData.status = status;
            }

            if (Object.prototype.hasOwnProperty.call(payload, 'order')) {
                const parsedOrder = normalizeBannerOrder(payload.order, null);
                if (parsedOrder === null) {
                    const error = new Error('Thứ tự hiển thị của banner phải là số nguyên lớn hơn hoặc bằng 0.');
                    error.status = 400;
                    throw error;
                }
                updateData.order = parsedOrder;
            }

            if (Object.prototype.hasOwnProperty.call(payload, 'position')) {
                const position = normalizeBannerPosition(payload.position, '');
                if (!position) {
                    const error = new Error('Vị trí banner không hợp lệ.');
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
            ensureDateRangeValid(nextStartDate, nextEndDate, 'banner');

            // Khi đổi mốc thời gian cần reset cờ để cron áp dụng đúng lịch mới.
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
