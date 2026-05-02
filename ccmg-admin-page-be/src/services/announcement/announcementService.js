import Announcement from '../../models/Announcement.js';
import { normalizeAnnouncementPriorities } from './announcementPriorityService.js';

const escapeRegex = (str) => {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

const createFlexibleRegex = (str) => {
    const escaped = escapeRegex(str.trim());
    const flexibleSpaces = escaped.replace(/\s+/g, '\\s+');
    return new RegExp(`^${flexibleSpaces}$`, 'i');
};

const normalizeAnnouncementDate = (value, fallback = null) => {
    if (value === null || value === undefined || value === '') return fallback;
    const parsedDate = value instanceof Date ? value : new Date(value);
    return Number.isNaN(parsedDate.getTime()) ? fallback : parsedDate;
};

const normalizeBoolean = (value, fallback = false) => (
    typeof value === 'boolean' ? value : fallback
);

const normalizePriorityUpdates = (updates = []) => {
    if (!Array.isArray(updates) || updates.length === 0) {
        const error = new Error('Danh sách cập nhật thứ tự ưu tiên không hợp lệ.');
        error.status = 400;
        throw error;
    }

    const normalized = updates.map((item) => {
        const id = typeof item?.id === 'string' ? item.id.trim() : '';
        const parsedPriority = Number.parseInt(item?.priority, 10);
        if (!id || !Number.isInteger(parsedPriority) || parsedPriority < 1) {
            const error = new Error('Mỗi phần tử cập nhật phải có id và priority >= 1.');
            error.status = 400;
            throw error;
        }
        return { id, priority: parsedPriority };
    });

    const idSet = new Set();
    for (const item of normalized) {
        if (idSet.has(item.id)) {
            const error = new Error('Danh sách cập nhật đang có id trùng lặp.');
            error.status = 400;
            throw error;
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

const buildDuplicateTitleError = () => {
    const error = new Error('Tiêu đề thông báo đã tồn tại.');
    error.status = 409;
    return error;
};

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
        id: doc.id,
        title: doc.title,
        targetUrl: doc.targetUrl,
        type: doc.type,
        isActive: doc.isActive,
        priority: doc.priority,
        startDate: doc.startDate,
        endDate: doc.endDate,
        autoStartExecutedAt: doc.autoStartExecutedAt || null,
        autoEndExecutedAt: doc.autoEndExecutedAt || null,
        effectiveStatus: doc.effectiveStatus
    };
};

export const createAnnouncement = async (payload) => {
    // Lấy priority cao nhất hiện tại để xếp thông báo mới xuống cuối danh sách.
    const lastItem = await Announcement.findOne().sort({ priority: -1 });
    const nextPriority = lastItem ? (lastItem.priority || 0) + 1 : 1;

    let { title, targetUrl, type, isActive, startDate, endDate } = payload;
    if (title) title = title.trim().replace(/\s+/g, ' ');
    await ensureNoDuplicateTitle(title);

    const normalizedStartDate = normalizeAnnouncementDate(startDate, new Date());
    const normalizedEndDate = normalizeAnnouncementDate(endDate, null);

    const announcement = await Announcement.create({
        title,
        targetUrl,
        type,
        isActive: normalizeBoolean(isActive, false),
        priority: nextPriority,
        startDate: normalizedStartDate,
        endDate: normalizedEndDate,
        autoStartExecutedAt: null,
        autoEndExecutedAt: null,
    });

    // Chuẩn hóa lại để không phát sinh trùng/hở priority khi dữ liệu cũ đang lệch.
    await normalizeAnnouncementPriorities(Announcement);
    const refreshedAnnouncement = await Announcement.findById(announcement._id);
    return mapAnnouncementDoc(refreshedAnnouncement || announcement);
};

export const listAnnouncements = async (options = {}) => {
    const { status } = options;
    const announcements = await Announcement.find().sort({ priority: 1 });

    let mapped = announcements.map(mapAnnouncementDoc);

    // Lọc theo trạng thái hiển thị.
    if (status === 'active') {
        mapped = mapped.filter(a => a.effectiveStatus);
    } else if (status === 'expired') {
        const now = new Date();
        mapped = mapped.filter(a => a.endDate && a.endDate < now);
    }

    return mapped;
};

export const updateAnnouncement = async (id, payload) => {
    const currentAnnouncement = await Announcement.findById(id);
    if (!currentAnnouncement) {
        throw new Error('Không tìm thấy thông báo.');
    }

    const updateData = { ...payload };
    if (updateData.title) {
        updateData.title = updateData.title.trim().replace(/\s+/g, ' ');
        await ensureNoDuplicateTitle(updateData.title, id);
    }

    if (Object.prototype.hasOwnProperty.call(payload, 'startDate')) {
        updateData.startDate = normalizeAnnouncementDate(payload.startDate, currentAnnouncement.startDate || new Date());
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'endDate')) {
        updateData.endDate = normalizeAnnouncementDate(payload.endDate, null);
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'priority')) {
        updateData.priority = Number(payload.priority);
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'isActive')) {
        updateData.isActive = normalizeBoolean(payload.isActive, currentAnnouncement.isActive);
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

    const announcement = await Announcement.findByIdAndUpdate(id, updateData, { returnDocument: 'after' });
    await normalizeAnnouncementPriorities(Announcement);
    const refreshedAnnouncement = await Announcement.findById(id);
    return mapAnnouncementDoc(refreshedAnnouncement || announcement);
};

// Cập nhật thứ tự ưu tiên theo lô để tránh gửi nhiều request đơn lẻ.
export const reorderAnnouncementPriorities = async (updates = []) => {
    const normalizedUpdates = normalizePriorityUpdates(updates);
    const ids = normalizedUpdates.map((item) => item.id);

    const existingDocs = await Announcement.find({ _id: { $in: ids } }, '_id priority').lean();
    if (existingDocs.length !== ids.length) {
        const existingIdSet = new Set(existingDocs.map((item) => String(item._id)));
        const missingIds = ids.filter((id) => !existingIdSet.has(id));
        const error = new Error(`Không tìm thấy thông báo: ${missingIds.join(', ')}`);
        error.status = 404;
        throw error;
    }

    const priorityById = new Map(normalizedUpdates.map((item) => [item.id, item.priority]));
    const bulkOps = existingDocs
        .filter((item) => Number(item.priority) !== Number(priorityById.get(String(item._id))))
        .map((item) => ({
            updateOne: {
                filter: { _id: item._id },
                update: { $set: { priority: priorityById.get(String(item._id)) } },
            },
        }));

    if (bulkOps.length > 0) {
        await Announcement.bulkWrite(bulkOps, { ordered: false });
    }

    const normalizedResult = await normalizeAnnouncementPriorities(Announcement);

    return {
        updatedCount: bulkOps.length,
        totalRequested: normalizedUpdates.length,
        normalizedCount: normalizedResult.normalizedCount,
    };
};

export const deleteAnnouncement = async (id) => {
    await Announcement.findByIdAndDelete(id);
    await normalizeAnnouncementPriorities(Announcement);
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
    reorderAnnouncementPriorities,
    deleteAnnouncement,
    checkDuplicateTitle
};
