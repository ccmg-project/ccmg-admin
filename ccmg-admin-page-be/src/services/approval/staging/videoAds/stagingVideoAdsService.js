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

export const createApprovalStagingVideoAdsService = (deps = {}) => {
    const {
        CHANGE_MODULE,
        getMappedTestTargetId,
        upsertResolvedMap,
        getStagingVideoAdModel,
        getProductionVideoAdModel,
        createFlexibleRegex,
        ensureDateRangeValid,
        isDifferentDate,
        normalizeAnnouncementDate,
        sanitizeId,
        normalizeVideoAdTitle,
    } = deps;

    const findVideoAdTestIdByTitle = async (title, excludeId = '') => {
        const normalizedTitle = normalizeVideoAdTitle(title);
        if (!normalizedTitle) return '';

        const VideoAdModel = getStagingVideoAdModel();
        const query = { title: { $regex: createFlexibleRegex(normalizedTitle) } };
        const normalizedExcludeId = sanitizeId(excludeId);
        if (normalizedExcludeId) {
            query._id = { $ne: normalizedExcludeId };
        }

        const matchedDoc = await VideoAdModel.findOne(query).sort({ updatedAt: -1 });
        return sanitizeId(matchedDoc?._id);
    };

    const ensureNoDuplicateVideoAdTitleOnTest = async (title, excludeId = '') => {
        const duplicatedId = await findVideoAdTestIdByTitle(title, excludeId);
        if (!duplicatedId) return;

        const error = new Error('Tiêu đề video ads đã tồn tại trên server test.');
        error.status = 409;
        throw error;
    };

    const resolveVideoAdTestTargetId = async ({ targetId, payload = null }) => {
        const normalizedTargetId = sanitizeId(targetId);
        if (!normalizedTargetId) {
            const error = new Error('Thiếu targetId khi lưu dữ liệu test cho video ads.');
            error.status = 400;
            throw error;
        }

        const VideoAdModel = getStagingVideoAdModel();
        const mappedTargetId = sanitizeId(await getMappedTestTargetId(CHANGE_MODULE.VIDEO_AD, normalizedTargetId));
        if (mappedTargetId) {
            const hasMappedDoc = await VideoAdModel.exists({ _id: mappedTargetId });
            if (hasMappedDoc) return mappedTargetId;
        }

        const hasDirectDoc = await VideoAdModel.exists({ _id: normalizedTargetId });
        if (hasDirectDoc) {
            await upsertResolvedMap(CHANGE_MODULE.VIDEO_AD, normalizedTargetId, normalizedTargetId);
            return normalizedTargetId;
        }

        const payloadTitle = normalizeVideoAdTitle(payload?.title);
        if (payloadTitle) {
            const foundByPayload = await findVideoAdTestIdByTitle(payloadTitle);
            if (foundByPayload) {
                await upsertResolvedMap(CHANGE_MODULE.VIDEO_AD, normalizedTargetId, foundByPayload);
                return foundByPayload;
            }
        }

        const ProductionVideoAdModel = getProductionVideoAdModel();
        const productionDoc = await ProductionVideoAdModel.findById(normalizedTargetId, 'title');
        if (productionDoc?.title) {
            const foundByProduction = await findVideoAdTestIdByTitle(productionDoc.title);
            if (foundByProduction) {
                await upsertResolvedMap(CHANGE_MODULE.VIDEO_AD, normalizedTargetId, foundByProduction);
                return foundByProduction;
            }
        }

        return '';
    };

    const stageCreateVideoAd = async ({ payload }) => {
        const VideoAdModel = getStagingVideoAdModel();
        const normalizedTitle = sanitizeId(payload?.title).replace(/\s+/g, ' ').trim();
        if (!normalizedTitle) {
            const error = new Error('Tiêu đề video ads không được để trống.');
            error.status = 400;
            throw error;
        }

        const normalizedLinkUrl = sanitizeId(payload?.linkUrl).trim();
        if (!normalizedLinkUrl) {
            const error = new Error('Đường dẫn đích của video ads là bắt buộc.');
            error.status = 400;
            throw error;
        }

        const normalizedVideoUrl = sanitizeId(payload?.videoUrl).trim();
        if (!normalizedVideoUrl) {
            const error = new Error('Video ads cần có video hợp lệ.');
            error.status = 400;
            throw error;
        }

        await ensureNoDuplicateVideoAdTitleOnTest(normalizedTitle);

        const startDate = normalizeAnnouncementDate(payload?.startDate, new Date());
        const endDate = normalizeAnnouncementDate(payload?.endDate, null);
        ensureDateRangeValid(startDate, endDate, 'video ads');

        const lastItem = await VideoAdModel.findOne({}, { order: 1 })
            .sort({ order: -1, createdAt: -1 })
            .lean();
        const nextOrder = normalizeVideoAdOrder(lastItem?.order, 0) + 1;
        const status = normalizeVideoAdStatus(payload?.status, 'active');
        const order = normalizeVideoAdOrder(payload?.order, nextOrder);
        const position = normalizeVideoAdPosition(payload?.position, 'HOME');

        return VideoAdModel.create({
            title: normalizedTitle,
            description: sanitizeId(payload?.description),
            videoUrl: normalizedVideoUrl,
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

    const stageUpdateVideoAd = async ({ targetId, payload = {} }) => {
        const VideoAdModel = getStagingVideoAdModel();
        const resolvedTestTargetId = await resolveVideoAdTestTargetId({ targetId, payload });
        if (!resolvedTestTargetId) {
            const error = new Error('Không tìm thấy video ads trên server test để cập nhật.');
            error.status = 404;
            throw error;
        }

        const beforeDoc = await VideoAdModel.findById(resolvedTestTargetId).lean();
        if (!beforeDoc) {
            const error = new Error('Không tìm thấy video ads trên server test để cập nhật.');
            error.status = 404;
            throw error;
        }

        const updateData = {};
        if (Object.prototype.hasOwnProperty.call(payload, 'title')) {
            const normalizedTitle = sanitizeId(payload?.title).replace(/\s+/g, ' ').trim();
            if (!normalizedTitle) {
                const error = new Error('Tiêu đề video ads không được để trống.');
                error.status = 400;
                throw error;
            }
            await ensureNoDuplicateVideoAdTitleOnTest(normalizedTitle, resolvedTestTargetId);
            updateData.title = normalizedTitle;
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'description')) {
            updateData.description = sanitizeId(payload?.description);
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'videoUrl')) {
            const normalizedVideoUrl = sanitizeId(payload?.videoUrl).trim();
            if (!normalizedVideoUrl) {
                const error = new Error('Video ads cần có video hợp lệ.');
                error.status = 400;
                throw error;
            }
            updateData.videoUrl = normalizedVideoUrl;
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'linkUrl')) {
            const normalizedLinkUrl = sanitizeId(payload?.linkUrl).trim();
            if (!normalizedLinkUrl) {
                const error = new Error('Đường dẫn đích của video ads là bắt buộc.');
                error.status = 400;
                throw error;
            }
            updateData.linkUrl = normalizedLinkUrl;
        }

        if (Object.prototype.hasOwnProperty.call(payload, 'status')) {
            const status = normalizeVideoAdStatus(payload?.status, '');
            if (!status) {
                const error = new Error('Trạng thái video ads không hợp lệ.');
                error.status = 400;
                throw error;
            }
            updateData.status = status;
        }

        if (Object.prototype.hasOwnProperty.call(payload, 'order')) {
            const parsedOrder = normalizeVideoAdOrder(payload?.order, null);
            if (parsedOrder === null) {
                const error = new Error('Thứ tự hiển thị của video ads phải là số nguyên lớn hơn hoặc bằng 0.');
                error.status = 400;
                throw error;
            }
            updateData.order = parsedOrder;
        }

        if (Object.prototype.hasOwnProperty.call(payload, 'position')) {
            const position = normalizeVideoAdPosition(payload?.position, '');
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
            updateData.startDate = normalizeAnnouncementDate(payload?.startDate, beforeDoc?.startDate || new Date());
        }
        if (hasEndDate) {
            updateData.endDate = normalizeAnnouncementDate(payload?.endDate, null);
        }

        const nextStartDate = hasStartDate ? updateData.startDate : beforeDoc?.startDate;
        const nextEndDate = hasEndDate ? updateData.endDate : beforeDoc?.endDate;
        ensureDateRangeValid(nextStartDate, nextEndDate, 'video ads');

        // Khi đổi mốc thời gian, cần reset marker để cron đánh giá lại theo lịch mới.
        if (hasStartDate && isDifferentDate(beforeDoc?.startDate, updateData.startDate)) {
            updateData.autoStartExecutedAt = null;
        }
        if (hasEndDate && isDifferentDate(beforeDoc?.endDate, updateData.endDate)) {
            updateData.autoEndExecutedAt = null;
        }

        const updatedDoc = await VideoAdModel.findByIdAndUpdate(resolvedTestTargetId, updateData, { returnDocument: 'after' });
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy video ads trên server test để cập nhật.');
            error.status = 404;
            throw error;
        }

        return {
            testTargetId: resolvedTestTargetId,
            before: beforeDoc,
            after: updatedDoc,
        };
    };

    const stageDeleteVideoAd = async ({ targetId, payload = null }) => {
        const VideoAdModel = getStagingVideoAdModel();
        const resolvedTestTargetId = await resolveVideoAdTestTargetId({ targetId, payload });
        if (!resolvedTestTargetId) {
            const error = new Error('Không tìm thấy video ads trên server test để xóa.');
            error.status = 404;
            throw error;
        }

        const deletedDoc = await VideoAdModel.findByIdAndDelete(resolvedTestTargetId);
        if (!deletedDoc) {
            const error = new Error('Không tìm thấy video ads trên server test để xóa.');
            error.status = 404;
            throw error;
        }

        return {
            testTargetId: resolvedTestTargetId,
            before: deletedDoc,
        };
    };

    return {
        stageCreateVideoAd,
        stageUpdateVideoAd,
        stageDeleteVideoAd,
    };
};

export default {
    createApprovalStagingVideoAdsService,
};
