import Announcement from '../models/Announcement.js';

const escapeRegex = (str) => {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

const createFlexibleRegex = (str) => {
    const escaped = escapeRegex(str.trim());
    const flexibleSpaces = escaped.replace(/\s+/g, '\\s+');
    return new RegExp(`^${flexibleSpaces}$`, 'i');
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
        effectiveStatus: doc.effectiveStatus
    };
};

export const createAnnouncement = async (payload) => {
    // Lấy priority cao nhất hiện tại
    const lastItem = await Announcement.findOne().sort({ priority: -1 });
    const nextPriority = lastItem ? (lastItem.priority || 0) + 1 : 1;

    let { title, targetUrl, type, isActive, startDate, endDate } = payload;
    if (title) title = title.trim().replace(/\s+/g, ' ');

    const announcement = await Announcement.create({
        title,
        targetUrl,
        type,
        isActive: isActive === true,
        priority: nextPriority,
        startDate: startDate ? new Date(startDate) : new Date(),
        endDate: endDate ? new Date(endDate) : null,
    });

    return mapAnnouncementDoc(announcement);
};

export const listAnnouncements = async (options = {}) => {
    const { status } = options;
    const announcements = await Announcement.find().sort({ priority: 1 });

    let mapped = announcements.map(mapAnnouncementDoc);

    // Lọc theo trạng thái
    if (status === 'active') {
        mapped = mapped.filter(a => a.effectiveStatus);
    } else if (status === 'expired') {
        const now = new Date();
        mapped = mapped.filter(a => a.endDate && a.endDate < now);
    }

    return mapped;
};

export const updateAnnouncement = async (id, payload) => {
    const updateData = { ...payload };
    if (updateData.title) updateData.title = updateData.title.trim().replace(/\s+/g, ' ');

    if (payload.startDate) updateData.startDate = new Date(payload.startDate);
    if (payload.endDate !== undefined) {
        updateData.endDate = payload.endDate ? new Date(payload.endDate) : null;
    }
    if (payload.priority !== undefined) {
        updateData.priority = Number(payload.priority);
    }

    const announcement = await Announcement.findByIdAndUpdate(id, updateData, { new: true });

    if (!announcement) {
        throw new Error('Không tìm thấy thông báo.');
    }

    return mapAnnouncementDoc(announcement);
};

export const deleteAnnouncement = async (id) => {
    await Announcement.findByIdAndDelete(id);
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
    deleteAnnouncement,
    checkDuplicateTitle
};
