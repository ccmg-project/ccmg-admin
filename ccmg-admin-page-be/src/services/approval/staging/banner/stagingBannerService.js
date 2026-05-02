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
        normalizeBoolean,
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

        const lastItem = await BannerModel.findOne().sort({ priority: -1 });
        const nextPriority = lastItem ? (lastItem.priority || 0) + 1 : 1;
        const parsedPriority = Number.parseInt(payload?.priority, 10);
        const priority = Number.isInteger(parsedPriority) && parsedPriority > 0 ? parsedPriority : nextPriority;

        return BannerModel.create({
            title: normalizedTitle,
            description: sanitizeId(payload?.description),
            imageUrl: normalizedImageUrl,
            linkUrl: normalizedLinkUrl,
            isActive: normalizeBoolean(payload?.isActive, true),
            priority,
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
        if (Object.prototype.hasOwnProperty.call(payload, 'isActive')) {
            updateData.isActive = normalizeBoolean(payload?.isActive, Boolean(beforeDoc?.isActive));
        }
        if (Object.prototype.hasOwnProperty.call(payload, 'priority')) {
            const parsedPriority = Number.parseInt(payload?.priority, 10);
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
