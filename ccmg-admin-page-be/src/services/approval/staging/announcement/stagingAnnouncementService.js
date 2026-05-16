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

export const createApprovalStagingAnnouncementService = (deps = {}) => {
    const {
        CHANGE_MODULE,
        getMappedTestTargetId,
        upsertResolvedMap,
        getStagingAnnouncementModel,
        getProductionAnnouncementModel,
        createFlexibleRegex,
        isDifferentDate,
        normalizeAnnouncementDate,
        normalizeAnnouncementOrderUpdates,
        sanitizeId,
        normalizeAnnouncementTitle,
        normalizeAnnouncementOrders,
    } = deps;

    const findAnnouncementTestIdByTitle = async (title, excludeId = '') => {
        const normalizedTitle = normalizeAnnouncementTitle(title);
        if (!normalizedTitle) return '';

        const AnnouncementModel = getStagingAnnouncementModel();
        const query = { title: { $regex: createFlexibleRegex(normalizedTitle) } };
        const normalizedExcludeId = sanitizeId(excludeId);
        if (normalizedExcludeId) {
            query._id = { $ne: normalizedExcludeId };
        }

        const matchedDoc = await AnnouncementModel.findOne(query).sort({ updatedAt: -1 });
        return sanitizeId(matchedDoc?._id);
    };

    const ensureNoDuplicateAnnouncementTitleOnTest = async (title, excludeId = '') => {
        const duplicatedId = await findAnnouncementTestIdByTitle(title, excludeId);
        if (!duplicatedId) return;

        const error = new Error('Tiêu đề thông báo đã tồn tại trên server test.');
        error.status = 409;
        throw error;
    };

    const resolveAnnouncementTestTargetId = async ({ targetId, payload = null }) => {
        const normalizedTargetId = sanitizeId(targetId);
        if (!normalizedTargetId) {
            const error = new Error('Thiếu targetId khi lưu dữ liệu test cho thông báo.');
            error.status = 400;
            throw error;
        }

        const AnnouncementModel = getStagingAnnouncementModel();
        const mappedTargetId = sanitizeId(await getMappedTestTargetId(CHANGE_MODULE.ANNOUNCEMENT, normalizedTargetId));
        if (mappedTargetId) {
            const hasMappedDoc = await AnnouncementModel.exists({ _id: mappedTargetId });
            if (hasMappedDoc) return mappedTargetId;
        }

        const hasDirectDoc = await AnnouncementModel.exists({ _id: normalizedTargetId });
        if (hasDirectDoc) {
            await upsertResolvedMap(CHANGE_MODULE.ANNOUNCEMENT, normalizedTargetId, normalizedTargetId);
            return normalizedTargetId;
        }

        const payloadTitle = normalizeAnnouncementTitle(payload?.title);
        if (payloadTitle) {
            const foundByPayload = await findAnnouncementTestIdByTitle(payloadTitle);
            if (foundByPayload) {
                await upsertResolvedMap(CHANGE_MODULE.ANNOUNCEMENT, normalizedTargetId, foundByPayload);
                return foundByPayload;
            }
        }

        const ProductionAnnouncementModel = getProductionAnnouncementModel();
        const productionDoc = await ProductionAnnouncementModel.findById(normalizedTargetId, 'title');
        if (productionDoc?.title) {
            const foundByProduction = await findAnnouncementTestIdByTitle(productionDoc.title);
            if (foundByProduction) {
                await upsertResolvedMap(CHANGE_MODULE.ANNOUNCEMENT, normalizedTargetId, foundByProduction);
                return foundByProduction;
            }
        }

        return '';
    };

    const stageCreateAnnouncement = async ({ payload }) => {
        const AnnouncementModel = getStagingAnnouncementModel();
        const normalizedTitle = sanitizeId(payload?.title).replace(/\s+/g, ' ').trim();
        if (!normalizedTitle) {
            const error = new Error('Tiêu đề thông báo không được để trống.');
            error.status = 400;
            throw error;
        }

        const normalizedTargetUrl = sanitizeId(payload?.targetUrl);
        if (!normalizedTargetUrl) {
            const error = new Error('Đường dẫn thông báo là bắt buộc.');
            error.status = 400;
            throw error;
        }

        await ensureNoDuplicateAnnouncementTitleOnTest(normalizedTitle);

        // Thông báo mới được thêm ở cuối danh sách hiển thị để giữ thứ tự ổn định.
        const lastItem = await AnnouncementModel.findOne({}, { order: 1 })
            .sort({ order: -1, createdAt: -1 })
            .lean();
        const nextOrder = normalizeAnnouncementOrder(lastItem?.order, 0) + 1;

        const createdDoc = await AnnouncementModel.create({
            title: normalizedTitle,
            targetUrl: normalizedTargetUrl,
            type: sanitizeId(payload?.type) || 'info',
            status: normalizeAnnouncementStatus(payload?.status, 'active'),
            order: normalizeAnnouncementOrder(payload?.order, nextOrder),
            startDate: normalizeAnnouncementDate(payload?.startDate, new Date()),
            endDate: normalizeAnnouncementDate(payload?.endDate, null),
            autoStartExecutedAt: null,
            autoEndExecutedAt: null,
        });

        await normalizeAnnouncementOrders(AnnouncementModel);
        const refreshedCreatedDoc = await AnnouncementModel.findById(createdDoc._id);
        return refreshedCreatedDoc || createdDoc;
    };

    const stageUpdateAnnouncement = async ({ targetId, payload }) => {
        const AnnouncementModel = getStagingAnnouncementModel();
        const resolvedTestTargetId = await resolveAnnouncementTestTargetId({ targetId, payload });
        if (!resolvedTestTargetId) {
            const error = new Error('Không tìm thấy thông báo trên server test để cập nhật.');
            error.status = 404;
            throw error;
        }

        const beforeDoc = await AnnouncementModel.findById(resolvedTestTargetId).lean();
        if (!beforeDoc) {
            const error = new Error('Không tìm thấy thông báo trên server test để cập nhật.');
            error.status = 404;
            throw error;
        }

        const updateData = {};
        if (Object.prototype.hasOwnProperty.call(payload || {}, 'title')) {
            const normalizedTitle = sanitizeId(payload?.title).replace(/\s+/g, ' ').trim();
            if (!normalizedTitle) {
                const error = new Error('Tiêu đề thông báo không được để trống.');
                error.status = 400;
                throw error;
            }
            await ensureNoDuplicateAnnouncementTitleOnTest(normalizedTitle, resolvedTestTargetId);
            updateData.title = normalizedTitle;
        }
        if (Object.prototype.hasOwnProperty.call(payload || {}, 'targetUrl')) {
            const normalizedTargetUrl = sanitizeId(payload?.targetUrl);
            if (!normalizedTargetUrl) {
                const error = new Error('Đường dẫn thông báo là bắt buộc.');
                error.status = 400;
                throw error;
            }
            updateData.targetUrl = normalizedTargetUrl;
        }
        if (Object.prototype.hasOwnProperty.call(payload || {}, 'type')) {
            updateData.type = sanitizeId(payload?.type) || beforeDoc.type || 'info';
        }
        if (Object.prototype.hasOwnProperty.call(payload || {}, 'status')) {
            const status = normalizeAnnouncementStatus(payload?.status, '');
            if (!status) {
                const error = new Error('Trạng thái thông báo không hợp lệ.');
                error.status = 400;
                throw error;
            }
            updateData.status = status;
        }
        if (Object.prototype.hasOwnProperty.call(payload || {}, 'order')) {
            updateData.order = normalizeAnnouncementOrder(payload?.order, 0);
        }
        if (Object.prototype.hasOwnProperty.call(payload || {}, 'startDate')) {
            updateData.startDate = normalizeAnnouncementDate(payload?.startDate, beforeDoc.startDate || new Date());
        }
        if (Object.prototype.hasOwnProperty.call(payload || {}, 'endDate')) {
            updateData.endDate = normalizeAnnouncementDate(payload?.endDate, null);
        }

        // Khi đổi mốc thời gian cần reset cờ xử lý tự động để cron đánh giá lại đúng lịch.
        if (Object.prototype.hasOwnProperty.call(updateData, 'startDate')) {
            if (isDifferentDate(beforeDoc.startDate, updateData.startDate)) {
                updateData.autoStartExecutedAt = null;
            }
        }
        if (Object.prototype.hasOwnProperty.call(updateData, 'endDate')) {
            if (isDifferentDate(beforeDoc.endDate, updateData.endDate)) {
                updateData.autoEndExecutedAt = null;
            }
        }

        const updatedDoc = await AnnouncementModel.findByIdAndUpdate(resolvedTestTargetId, updateData, { returnDocument: 'after' });
        if (!updatedDoc) {
            const error = new Error('Không tìm thấy thông báo trên server test để cập nhật.');
            error.status = 404;
            throw error;
        }

        await normalizeAnnouncementOrders(AnnouncementModel);
        const refreshedUpdatedDoc = await AnnouncementModel.findById(resolvedTestTargetId);

        return {
            testTargetId: resolvedTestTargetId,
            before: beforeDoc,
            after: refreshedUpdatedDoc || updatedDoc,
        };
    };

    const stageReorderAnnouncementPriorities = async ({ payload }) => {
        const AnnouncementModel = getStagingAnnouncementModel();
        const normalizedUpdates = normalizeAnnouncementOrderUpdates(payload?.orderUpdates || []);
        const ids = normalizedUpdates.map((item) => item.id);

        const existingDocs = await AnnouncementModel.find(
            { _id: { $in: ids } },
            '_id title order updatedAt'
        ).lean();

        if (existingDocs.length !== ids.length) {
            const existingIdSet = new Set(existingDocs.map((item) => sanitizeId(item?._id)));
            const missingIds = ids.filter((id) => !existingIdSet.has(id));
            const error = new Error(`Không tìm thấy thông báo trên server test: ${missingIds.join(', ')}`);
            error.status = 404;
            throw error;
        }

        const updateById = new Map(normalizedUpdates.map((item) => [item.id, item.order]));
        const beforeItems = existingDocs.map((item) => ({
            id: sanitizeId(item?._id),
            title: sanitizeId(item?.title),
            order: normalizeAnnouncementOrder(item?.order, 0),
            updatedAt: item?.updatedAt || null,
        }));

        const bulkOps = existingDocs
            .filter((item) => {
                const currentOrder = normalizeAnnouncementOrder(item?.order, 0);
                return Number(currentOrder) !== Number(updateById.get(sanitizeId(item?._id)));
            })
            .map((item) => ({
                updateOne: {
                    filter: { _id: item._id },
                    update: { $set: { order: updateById.get(sanitizeId(item._id)) } },
                },
            }));

        if (bulkOps.length > 0) {
            await AnnouncementModel.bulkWrite(bulkOps, { ordered: false });
        }

        const normalizedResult = await normalizeAnnouncementOrders(AnnouncementModel);
        const afterDocs = await AnnouncementModel.find(
            { _id: { $in: ids } },
            '_id title order updatedAt'
        ).lean();

        const afterDocMap = new Map(afterDocs.map((item) => [sanitizeId(item?._id), item]));
        const afterItems = ids
            .map((id) => {
                const item = afterDocMap.get(id);
                if (!item) return null;
                return {
                    id,
                    title: sanitizeId(item?.title),
                    order: normalizeAnnouncementOrder(item?.order, 0),
                    updatedAt: item?.updatedAt || null,
                };
            })
            .filter(Boolean);

        return {
            testTargetId: '',
            before: {
                reorderItems: beforeItems,
                changedCount: bulkOps.length,
            },
            after: {
                reorderItems: afterItems,
                changedCount: normalizedResult.normalizedCount,
            },
            changedCount: normalizedResult.normalizedCount,
        };
    };

    const stageDeleteAnnouncement = async ({ targetId, payload = null }) => {
        const AnnouncementModel = getStagingAnnouncementModel();
        const resolvedTestTargetId = await resolveAnnouncementTestTargetId({ targetId, payload });
        if (!resolvedTestTargetId) {
            const error = new Error('Không tìm thấy thông báo trên server test để xóa.');
            error.status = 404;
            throw error;
        }

        const deletedDoc = await AnnouncementModel.findByIdAndDelete(resolvedTestTargetId);
        if (!deletedDoc) {
            const error = new Error('Không tìm thấy thông báo trên server test để xóa.');
            error.status = 404;
            throw error;
        }

        await normalizeAnnouncementOrders(AnnouncementModel);

        return {
            testTargetId: resolvedTestTargetId,
            before: deletedDoc,
        };
    };

    return {
        stageCreateAnnouncement,
        stageUpdateAnnouncement,
        stageReorderAnnouncementPriorities,
        stageDeleteAnnouncement,
    };
};

export default {
    createApprovalStagingAnnouncementService,
};
