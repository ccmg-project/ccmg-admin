// Service quản lý tin tức & thông báo (announcements)
import { getFirestore } from '../config/firebase.js';

const firestore = getFirestore();
const ANNOUNCEMENTS_COLLECTION = 'announcements';

// Map document Firestore thành object announcement
const mapAnnouncementDoc = (doc) => {
    if (!doc.exists) return null;
    const data = doc.data();
    return {
        id: doc.id,
        ...data,
        startDate: data.startDate ? data.startDate.toDate() : null,
        endDate: data.endDate ? data.endDate.toDate() : null,
        createdAt: data.createdAt ? data.createdAt.toDate() : null,
        updatedAt: data.updatedAt ? data.updatedAt.toDate() : null,
    };
};

// Tạo thông báo mới với priority tự động tăng
export const createAnnouncement = async (payload) => {
    const collectionRef = firestore.collection(ANNOUNCEMENTS_COLLECTION);

    // Lấy priority cao nhất hiện tại
    const snapshot = await collectionRef
        .orderBy('priority', 'desc')
        .limit(1)
        .get();

    let nextPriority = 1;
    if (!snapshot.empty) {
        const lastItem = snapshot.docs[0].data();
        nextPriority = (lastItem.priority || 0) + 1;
    }

    const { title, targetUrl, type, isActive, startDate, endDate } = payload;

    const newDocData = {
        title,
        targetUrl,
        type,
        isActive: isActive === true,
        priority: nextPriority,
        startDate: startDate ? new Date(startDate) : new Date(),
        endDate: endDate ? new Date(endDate) : null,
    };

    const docRef = await collectionRef.add(newDocData);
    const newDoc = await docRef.get();

    return mapAnnouncementDoc(newDoc);
};

// Lấy danh sách thông báo với bộ lọc trạng thái
export const listAnnouncements = async (options = {}) => {
    const { status } = options;
    let query = firestore.collection(ANNOUNCEMENTS_COLLECTION);

    const snapshot = await query.orderBy('priority', 'asc').get();

    let announcements = snapshot.docs.map(mapAnnouncementDoc);

    const now = new Date();

    // Lọc theo trạng thái
    if (status === 'active') {
        announcements = announcements.filter(a => {
            const isTimeValid = a.startDate <= now && (!a.endDate || a.endDate >= now);
            return a.isActive && isTimeValid;
        });
    } else if (status === 'expired') {
        announcements = announcements.filter(a => {
            return a.endDate && a.endDate < now;
        });
    }

    return announcements;
};

// Cập nhật thông báo
export const updateAnnouncement = async (id, payload) => {
    const docRef = firestore.collection(ANNOUNCEMENTS_COLLECTION).doc(id);
    const doc = await docRef.get();

    if (!doc.exists) {
        throw new Error('Không tìm thấy thông báo.');
    }

    const { title, targetUrl, type, isActive, startDate, endDate, priority } = payload;

    const updateData = {};

    if (title !== undefined) updateData.title = title;
    if (targetUrl !== undefined) updateData.targetUrl = targetUrl;
    if (type !== undefined) updateData.type = type;
    if (isActive !== undefined) updateData.isActive = isActive;
    if (startDate !== undefined) updateData.startDate = startDate ? new Date(startDate) : new Date();

    if (endDate !== undefined) updateData.endDate = endDate ? new Date(endDate) : null;

    if (priority !== undefined) updateData.priority = Number(priority);

    await docRef.update(updateData);

    const updatedDoc = await docRef.get();
    return mapAnnouncementDoc(updatedDoc);
};

// Xóa thông báo
export const deleteAnnouncement = async (id) => {
    await firestore.collection(ANNOUNCEMENTS_COLLECTION).doc(id).delete();
    return true;
};

export default {
    createAnnouncement,
    listAnnouncements,
    updateAnnouncement,
    deleteAnnouncement
};
