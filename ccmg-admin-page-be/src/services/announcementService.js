// Service quản lý tin tức & thông báo (announcements)
import { getFirestore } from '../config/firebase.js';

const firestore = getFirestore();
const ANNOUNCEMENTS_COLLECTION = 'announcements';


/** Logic status - startDate & endDate
 * Tính trạng thái hiệu lực:
 * - Trước startDate → Hidden (false)
 * - Trong khoảng startDate-endDate:
 *   + Nếu status được thay đổi thủ công TRONG khoảng này → Tuân theo manual status (isActive)
 *   + Nếu không (hoặc thay đổi trước đó) → Mặc định Visible (true)
 * - Sau endDate → Hidden (false)
 */
/**
 * - isActive = true VÀ trong thời gian hoạt động -> Visible (true)
 * - isActive = false HOẶC ngoài thời gian -> Hidden (false)
 */
const getEffectiveStatus = (isActive, startDate, endDate) => {
    if (!isActive) return false;

    const now = new Date();

    // Chưa tới giờ bắt đầu
    if (startDate && now < startDate) return false;

    // Đã qua giờ kết thúc
    if (endDate && now > endDate) return false;

    return true;
};

// Map document Firestore thành object announcement
const mapAnnouncementDoc = (doc) => {
    if (!doc.exists) return null;
    const data = doc.data();

    // Parse dates
    const startDate = data.startDate?.toDate ? data.startDate.toDate() : (data.startDate ? new Date(data.startDate) : null);
    const endDate = data.endDate?.toDate ? data.endDate.toDate() : (data.endDate ? new Date(data.endDate) : null);

    return {
        id: doc.id,
        ...data,
        startDate,
        endDate,
        // Trạng thái hiệu lực (tính toán động)
        effectiveStatus: getEffectiveStatus(data.isActive, startDate, endDate)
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

    // Lọc theo trạng thái
    if (status === 'active') {
        announcements = announcements.filter(a => a.effectiveStatus);
    } else if (status === 'expired') {
        const now = new Date();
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

// Kiểm tra trùng tiêu đề thông báo
export const checkDuplicateTitle = async (title, excludeId = null) => {
    const titleToCheck = (title || '').trim();
    if (!titleToCheck) return false;

    const snapshot = await firestore
        .collection(ANNOUNCEMENTS_COLLECTION)
        .where('title', '==', titleToCheck)
        .get();

    if (!snapshot.empty) {
        if (!excludeId) return true;
        return snapshot.docs.some(doc => doc.id !== excludeId);
    }

    return false;
};

export default {
    createAnnouncement,
    listAnnouncements,
    updateAnnouncement,
    deleteAnnouncement,
    checkDuplicateTitle
};
