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

export const createApprovalStagingBannerService = (deps = {}) => {
    const {
        CHANGE_MODULE,
        getMappedTestTargetId,
        upsertResolvedMap,
        getStagingBannerModel,
        getProductionBannerModel,
        createFlexibleRegex,
        ensureDateRangeValid,
        isDifferentDate,
        normalizeAnnouncementDate,
        normalizeBannerTitle,
        sanitizeId,
    } = deps;

    const findBannerTestIdByTitle = async (title, excludeId = '') => {
        const normalizedTitle = normalizeBannerTitle(title);
        if (!normalizedTitle) return '';

        const BannerModel = getStagingBannerModel();
        const query = { title: { $regex: createFlexibleRegex(normalizedTitle) } };
        const normalizedExcludeId = sanitizeId(excludeId);
        if (normalizedExcludeId) {
            query._id = { $ne: normalizedExcludeId };
        }

        const matchedDoc = await BannerModel.findOne(query).sort({ updatedAt: -1 });
        return sanitizeId(matchedDoc?._id);
    };

    const ensureNoDuplicateBannerTitleOnTest = async (title, excludeId = '') => {
        const duplicatedId = await findBannerTestIdByTitle(title, excludeId);
        if (!duplicatedId) return;

        const error = new Error('Tiêu đề banner đã tồn tại trên server test.');
        error.status = 409;
        throw error;
    };

    const resolveBannerTestTargetId = async ({ targetId, payload = null }) => {
        const normalizedTargetId = sanitizeId(targetId);
        if (!normalizedTargetId) {
            const error = new Error('Thiếu targetId khi lưu dữ liệu test cho banner.');
            error.status = 400;
            throw error;
        }

        const BannerModel = getStagingBannerModel();
        const mappedTargetId = sanitizeId(await getMappedTestTargetId(CHANGE_MODULE.BANNER, normalizedTargetId));
        if (mappedTargetId) {
            const hasMappedDoc = await BannerModel.exists({ _id: mappedTargetId });
            if (hasMappedDoc) return mappedTargetId;
        }

        const hasDirectDoc = await BannerModel.exists({ _id: normalizedTargetId });
        if (hasDirectDoc) {
            await upsertResolvedMap(CHANGE_MODULE.BANNER, normalizedTargetId, normalizedTargetId);
            return normalizedTargetId;
        }

        const payloadTitle = normalizeBannerTitle(payload?.title);
        if (payloadTitle) {
            const foundByPayload = await findBannerTestIdByTitle(payloadTitle);
            if (foundByPayload) {
                await upsertResolvedMap(CHANGE_MODULE.BANNER, normalizedTargetId, foundByPayload);
                return foundByPayload;
            }
        }

        const ProductionBannerModel = getProductionBannerModel();
        const productionDoc = await ProductionBannerModel.findById(normalizedTargetId, 'title');
        if (productionDoc?.title) {
            const foundByProduction = await findBannerTestIdByTitle(productionDoc.title);
            if (foundByProduction) {
                await upsertResolvedMap(CHANGE_MODULE.BANNER, normalizedTargetId, foundByProduction);
                return foundByProduction;
            }
        }

        return '';
    };

    const stageCreateBanner = async ({ payload }) => {
        const BannerModel = getStagingBannerModel();
        const normalizedTitle = sanitizeId(payload?.title).replace(/\s+/g, ' ').trim();
        if (!normalizedTitle) {
            const error = new Error('Tiêu đề banner không được để trống.');
            error.status = 400;
            throw error;
        }

        const normalizedLinkUrl = sanitizeId(payload?.linkUrl).trim();
        if (!normalizedLinkUrl) {
            const error = new Error('Đường dẫn đích của banner là bắt buộc.');
            error.status = 400;
            throw error;
        }

        const normalizedImageUrl = sanitizeId(payload?.imageUrl).trim();
        if (!normalizedImageUrl) {
            const error = new Error('Banner cần có hình ảnh hợp lệ.');
            error.status = 400;
            throw error;
        }

        await ensureNoDuplicateBannerTitleOnTest(normalizedTitle);

        const startDate = normalizeAnnouncementDate(payload?.startDate, new Date());
        const endDate = normalizeAnnouncementDate(payload?.endDate, null);
        ensureDateRangeValid(startDate, endDate, 'banner');

        const lastItem = await BannerModel.findOne({}, { order: 1 })
            .sort({ order: -1, createdAt: -1 })
            .lean();
        const nextOrder = normalizeBannerOrder(lastItem?.order, 0) + 1;
        const status = normalizeBannerStatus(payload?.status, 'active');
        const order = normalizeBannerOrder(payload?.order, nextOrder);
        const position = normalizeBannerPosition(payload?.position, 'HOME');

        return BannerModel.create({
            title: normalizedTitle,
            description: sanitizeId(payload?.description),
            imageUrl: normalizedImageUrl,
            linkUrl: normalizedLinkUrl,
            status,
            order,
            position,
            startDate,
            endDate,
            autoStartExecutedAt: null,
            autoEndExecutedAt: null,
        });
    };

    const stageUpdateBanner = async ({ targetId, payload = {} }) => {
        const BannerModel = getStagingBannerModel();
        const resolvedTestTargetId = await resolveBannerTestTargetId({ targetId, payload });
        if (!resolvedTestTargetId) {
            const error = new Error('Không tìm thấy banner trên server test để cập nhật.');
            error.status = 404;
            throw error;
        }

        const beforeDoc = await BannerModel.findById(resolvedTestTargetId).lean();
        if (!beforeDoc) {
            const error = new Error('Không tìm thấy banner trên server test để cập nhật.');
            error.status = 404;
            throw error;
        }

        const updateData = {};
        if (Object.prototype.hasOwnProperty.call(payload, 'title')) {
            const normalizedTitle = sanitizeId(payload?.title).replace(/\s+/g, ' ').trim();
            if (!normalizedTitle) {
                const error = new Error('Tiêu đề banner không được để trống.');
                error.status = 400;
                throw error;
            }
            await ensureNoDuplicateBannerTitleOnTest(normalizedTitle, resolvedTestTargetId);
            updateData.title = normalizedTitle;
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'description')) {
            updateData.description = sanitizeId(payload?.description);
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'imageUrl')) {
            const normalizedImageUrl = sanitizeId(payload?.imageUrl).trim();
            if (!normalizedImageUrl) {
                const error = new Error('Banner cần có hình ảnh hợp lệ.');
                error.status = 400;
                throw error;
            }
            updateData.imageUrl = normalizedImageUrl;
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'linkUrl')) {
            const normalizedLinkUrl = sanitizeId(payload?.linkUrl).trim();
            if (!normalizedLinkUrl) {
                const error = new Error('Đường dẫn đích của banner là bắt buộc.');
                error.status = 400;
                throw error;
            }
            updateData.linkUrl = normalizedLinkUrl;
        }

        if (Object.prototype.hasOwnProperty.call(payload, 'status')) {
            const status = normalizeBannerStatus(payload?.status, '');
            if (!status) {
                const error = new Error('Trạng thái banner không hợp lệ.');
                error.status = 400;
                throw error;
            }
            updateData.status = status;
        }

        if (Object.prototype.hasOwnProperty.call(payload, 'order')) {
            const parsedOrder = normalizeBannerOrder(payload?.order, null);
            if (parsedOrder === null) {
                const error = new Error('Thứ tự hiển thị của banner phải là số nguyên lớn hơn hoặc bằng 0.');
                error.status = 400;
                throw error;
            }
            updateData.order = parsedOrder;
        }

        if (Object.prototype.hasOwnProperty.call(payload, 'position')) {
            const position = normalizeBannerPosition(payload?.position, '');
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
            updateData.startDate = normalizeAnnouncementDate(payload?.startDate, beforeDoc?.startDate || new Date());
        }
        if (hasEndDate) {
            updateData.endDate = normalizeAnnouncementDate(payload?.endDate, null);
        }

        const nextStartDate = hasStartDate ? updateData.startDate : beforeDoc?.startDate;
        const nextEndDate = hasEndDate ? updateData.endDate : beforeDoc?.endDate;
        ensureDateRangeValid(nextStartDate, nextEndDate, 'banner');

        // Khi đổi mốc thời gian, cần reset marker để cron đánh giá lại theo lịch mới.
        if (hasStartDate && isDifferentDate(beforeDoc?.startDate, updateData.startDate)) {
            updateData.autoStartExecutedAt = null;
        }
        if (hasEndDate && isDifferentDate(beforeDoc?.endDate, updateData.endDate)) {
            updateData.autoEndExecutedAt = null;
        }

        const updatedDoc = await BannerModel.findByIdAndUpdate(resolvedTestTargetId, updateData, { returnDocument: 'after' });
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy banner trên server test để cập nhật.');
            error.status = 404;
            throw error;
        }

        return {
            testTargetId: resolvedTestTargetId,
            before: beforeDoc,
            after: updatedDoc,
        };
    };

    const stageDeleteBanner = async ({ targetId, payload = null }) => {
        const BannerModel = getStagingBannerModel();
        const resolvedTestTargetId = await resolveBannerTestTargetId({ targetId, payload });
        if (!resolvedTestTargetId) {
            const error = new Error('Không tìm thấy banner trên server test để xóa.');
            error.status = 404;
            throw error;
        }

        const deletedDoc = await BannerModel.findByIdAndDelete(resolvedTestTargetId);
        if (!deletedDoc) {
            const error = new Error('Không tìm thấy banner trên server test để xóa.');
            error.status = 404;
            throw error;
        }

        return {
            testTargetId: resolvedTestTargetId,
            before: deletedDoc,
        };
    };

    return {
        stageCreateBanner,
        stageUpdateBanner,
        stageDeleteBanner,
    };
};

export default {
    createApprovalStagingBannerService,
};
