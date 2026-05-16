import Announcement, { ANNOUNCEMENT_STATUS } from '../../models/Announcement.js';
import { normalizeAnnouncementOrders } from './announcementOrderService.js';

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const createFlexibleRegex = (str) => {
    const escaped = escapeRegex(str.trim());
    const flexibleSpaces = escaped.replace(/\s+/g, '\\s+');
    return new RegExp(`^${flexibleSpaces}$`, 'i');
};

const createHttpError = (message, status = 400) => {
    const error = new Error(message);
    error.status = status;
    return error;
};

const normalizeAnnouncementDate = (value, fallback = null) => {
    if (value === null || value === undefined || value === '') return fallback;
    const parsedDate = value instanceof Date ? value : new Date(value);
    return Number.isNaN(parsedDate.getTime()) ? fallback : parsedDate;
};

const normalizeAnnouncementStatus = (value, fallback = ANNOUNCEMENT_STATUS.ACTIVE) => {
    const normalized = String(value || '').trim().toLowerCase();
    if (Object.values(ANNOUNCEMENT_STATUS).includes(normalized)) return normalized;
    return fallback;
};

const normalizeAnnouncementOrder = (value, fallback = 0) => {
    const parsed = Number.parseInt(value, 10);
    if (Number.isInteger(parsed) && parsed >= 0) return parsed;
    return fallback;
};

const normalizeOrderUpdates = (updates = []) => {
    if (!Array.isArray(updates) || updates.length === 0) {
        throw createHttpError('Danh sách cập nhật thứ tự hiển thị không hợp lệ.', 400);
    }

    const normalized = updates.map((item) => {
        const id = typeof item?.id === 'string' ? item.id.trim() : '';
        const parsedOrder = Number.parseInt(item?.order, 10);
        if (!id || !Number.isInteger(parsedOrder) || parsedOrder < 0) {
            throw createHttpError('Mỗi phần tử cập nhật phải có id và order >= 0.', 400);
        }
        return { id, order: parsedOrder };
    });

    const idSet = new Set();
    for (const item of normalized) {
        if (idSet.has(item.id)) {
            throw createHttpError('Danh sách cập nhật đang có id trùng lặp.', 400);
        }
        idSet.add(item.id);
    }

    return normalized;
};

const isDifferentDate = (oldValue, newValue) => {
    const oldDate = normalizeAnnouncementDate(oldValue, null);
    const newDate = normalizeAnnouncementDate(newValue, null);
    if (!oldDate && !newDate) return false;
    if (!oldDate || !newDate) return true;
    return oldDate.getTime() !== newDate.getTime();
};

const buildDuplicateTitleError = () => createHttpError('Tiêu đề thông báo đã tồn tại.', 409);

const ensureNoDuplicateTitle = async (title, excludeId = '') => {
    if (!title) return;
    const query = { title: { $regex: createFlexibleRegex(title) } };
    const normalizedExcludeId = typeof excludeId === 'string' ? excludeId.trim() : '';
    if (normalizedExcludeId) {
        query._id = { $ne: normalizedExcludeId };
    }

    const exists = await Announcement.exists(query);
    if (exists) {
        throw buildDuplicateTitleError();
    }
};

const mapAnnouncementDoc = (doc) => {
    if (!doc) return null;

    return {
        id: doc.id || doc._id?.toString(),
        title: doc.title,
        targetUrl: doc.targetUrl,
        type: doc.type,
        status: normalizeAnnouncementStatus(doc.status, ANNOUNCEMENT_STATUS.INACTIVE),
        order: normalizeAnnouncementOrder(doc.order, 0),
        startDate: doc.startDate,
        endDate: doc.endDate,
        autoStartExecutedAt: doc.autoStartExecutedAt || null,
        autoEndExecutedAt: doc.autoEndExecutedAt || null,
        effectiveStatus: doc.effectiveStatus,
    };
};

export const createAnnouncement = async (payload) => {
    // Lấy order lớn nhất hiện tại để thêm thông báo mới xuống cuối danh sách.
    const lastItem = await Announcement.findOne({}, { order: 1 })
        .sort({ order: -1, createdAt: -1 })
        .lean();
    const nextOrder = normalizeAnnouncementOrder(lastItem?.order, 0) + 1;

    let { title, targetUrl, type, startDate, endDate } = payload;
    title = (title || '').trim().replace(/\s+/g, ' ');
    await ensureNoDuplicateTitle(title);

    const normalizedStartDate = normalizeAnnouncementDate(startDate, new Date());
    const normalizedEndDate = normalizeAnnouncementDate(endDate, null);

    const status = normalizeAnnouncementStatus(payload?.status, ANNOUNCEMENT_STATUS.ACTIVE);
    const order = normalizeAnnouncementOrder(payload?.order, nextOrder);

    const announcement = await Announcement.create({
        title,
        targetUrl,
        type,
        status,
        order,
        startDate: normalizedStartDate,
        endDate: normalizedEndDate,
        autoStartExecutedAt: null,
        autoEndExecutedAt: null,
    });

    // Chuẩn hóa lại để không phát sinh trùng/hở thứ tự khi dữ liệu cũ đang lệch.
    await normalizeAnnouncementOrders(Announcement);
    const refreshedAnnouncement = await Announcement.findById(announcement._id);
    return mapAnnouncementDoc(refreshedAnnouncement || announcement);
};

export const listAnnouncements = async (options = {}) => {
    const { status } = options;
    const announcements = await Announcement.find().sort({ order: 1, createdAt: 1 });

    let mapped = announcements.map(mapAnnouncementDoc);

    // Lọc theo trạng thái hiển thị thực tế.
    if (status === 'active') {
        mapped = mapped.filter((item) => item.effectiveStatus);
    } else if (status === 'expired') {
        const now = new Date();
        mapped = mapped.filter((item) => item.endDate && item.endDate < now);
    }

    return mapped;
};

export const updateAnnouncement = async (id, payload) => {
    const currentAnnouncement = await Announcement.findById(id).lean();
    if (!currentAnnouncement) {
        throw createHttpError('Không tìm thấy thông báo.', 404);
    }

    const updateData = { ...payload };
    if (Object.prototype.hasOwnProperty.call(updateData, 'title')) {
        updateData.title = (updateData.title || '').trim().replace(/\s+/g, ' ');
        await ensureNoDuplicateTitle(updateData.title, id);
    }

    if (Object.prototype.hasOwnProperty.call(payload, 'startDate')) {
        updateData.startDate = normalizeAnnouncementDate(payload.startDate, currentAnnouncement.startDate || new Date());
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'endDate')) {
        updateData.endDate = normalizeAnnouncementDate(payload.endDate, null);
    }

    if (Object.prototype.hasOwnProperty.call(payload, 'status')) {
        const nextStatus = normalizeAnnouncementStatus(payload.status, null);
        if (!nextStatus) {
            throw createHttpError('Trạng thái thông báo không hợp lệ.', 400);
        }
        updateData.status = nextStatus;
    }

    if (Object.prototype.hasOwnProperty.call(payload, 'order')) {
        const nextOrder = normalizeAnnouncementOrder(payload.order, null);
        if (nextOrder === null) {
            throw createHttpError('Thứ tự hiển thị phải là số nguyên từ 0 trở lên.', 400);
        }
        updateData.order = nextOrder;
    }

    // Khi thay đổi mốc thời gian, reset marker auto để cron xử lý lại đúng lịch.
    if (Object.prototype.hasOwnProperty.call(updateData, 'startDate')) {
        if (isDifferentDate(currentAnnouncement.startDate, updateData.startDate)) {
            updateData.autoStartExecutedAt = null;
        }
    }
    if (Object.prototype.hasOwnProperty.call(updateData, 'endDate')) {
        if (isDifferentDate(currentAnnouncement.endDate, updateData.endDate)) {
            updateData.autoEndExecutedAt = null;
        }
    }

    Object.keys(updateData).forEach((key) => updateData[key] === undefined && delete updateData[key]);

    const announcement = await Announcement.findByIdAndUpdate(id, updateData, { returnDocument: 'after' });
    await normalizeAnnouncementOrders(Announcement);
    const refreshedAnnouncement = await Announcement.findById(id);
    return mapAnnouncementDoc(refreshedAnnouncement || announcement);
};

// Cập nhật thứ tự hiển thị theo lô để tránh gửi nhiều request đơn lẻ.
export const reorderAnnouncementOrders = async (updates = []) => {
    const normalizedUpdates = normalizeOrderUpdates(updates);
    const ids = normalizedUpdates.map((item) => item.id);

    const existingDocs = await Announcement.find({ _id: { $in: ids } }, '_id order').lean();
    if (existingDocs.length !== ids.length) {
        const existingIdSet = new Set(existingDocs.map((item) => String(item._id)));
        const missingIds = ids.filter((id) => !existingIdSet.has(id));
        throw createHttpError(`Không tìm thấy thông báo: ${missingIds.join(', ')}`, 404);
    }

    const orderById = new Map(normalizedUpdates.map((item) => [item.id, item.order]));
    const bulkOps = existingDocs
        .filter((item) => Number(item.order) !== Number(orderById.get(String(item._id))))
        .map((item) => ({
            updateOne: {
                filter: { _id: item._id },
                update: { $set: { order: orderById.get(String(item._id)) } },
            },
        }));

    if (bulkOps.length > 0) {
        await Announcement.bulkWrite(bulkOps, { ordered: false });
    }

    const normalizedResult = await normalizeAnnouncementOrders(Announcement);

    return {
        updatedCount: bulkOps.length,
        totalRequested: normalizedUpdates.length,
        normalizedCount: normalizedResult.normalizedCount,
    };
};

export const deleteAnnouncement = async (id) => {
    await Announcement.findByIdAndDelete(id);
    await normalizeAnnouncementOrders(Announcement);
    return true;
};

export const checkDuplicateTitle = async (title, excludeId = null) => {
    if (!title) return false;
    const regex = createFlexibleRegex(title);

    const query = { title: { $regex: regex } };
    if (excludeId) query._id = { $ne: excludeId };

    const exists = await Announcement.exists(query);
    return !!exists;
};

export default {
    createAnnouncement,
    listAnnouncements,
    updateAnnouncement,
    reorderAnnouncementOrders,
    deleteAnnouncement,
    checkDuplicateTitle,
};
