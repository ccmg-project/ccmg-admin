// Service quản lý chủ đề (topics) trong khóa học
import { getFirestore } from '../config/firebase.js';

const firestore = getFirestore();
const COURSES_COLLECTION = 'courses';
const TOPICS_COLLECTION = 'topics';

// Làm sạch ID: bỏ khoảng trắng, chuyển về string
const sanitizeId = (value) => (typeof value === 'string' || typeof value === 'number' ? value.toString().trim() : '');

// Map document Firestore thành object topic
const mapTopicDoc = (doc) => {
    if (!doc.exists) return null;
    const data = doc.data();
    return {
        id: doc.id,
        ...data,
        createdAt: doc.createTime ? doc.createTime.toDate() : (data.createdAt?.toDate ? data.createdAt.toDate() : data.createdAt),
        updatedAt: doc.updateTime ? doc.updateTime.toDate() : (data.updatedAt?.toDate ? data.updatedAt.toDate() : data.updatedAt),
    };
};

// Tạo chủ đề mới
export const createTopic = async (courseId, payload) => {
    const sanitizedCourseId = sanitizeId(courseId);
    if (!sanitizedCourseId) throw new Error('Thiếu ID khóa học.');

    const topicRef = firestore
        .collection(COURSES_COLLECTION)
        .doc(sanitizedCourseId)
        .collection(TOPICS_COLLECTION)
        .doc();

    const now = new Date();
    const topicData = {
        ...payload,
        createdAt: now,
        updatedAt: now,
    };

    await topicRef.set(topicData);
    const snapshot = await topicRef.get();
    return mapTopicDoc(snapshot);
};

// Cập nhật chủ đề
export const updateTopic = async (courseId, topicId, payload) => {
    const sanitizedCourseId = sanitizeId(courseId);
    const sanitizedTopicId = sanitizeId(topicId);
    if (!sanitizedCourseId || !sanitizedTopicId) throw new Error('Thiếu ID khóa học hoặc ID chủ đề.');

    const topicRef = firestore
        .collection(COURSES_COLLECTION)
        .doc(sanitizedCourseId)
        .collection(TOPICS_COLLECTION)
        .doc(sanitizedTopicId);

    const snapshot = await topicRef.get();
    if (!snapshot.exists) {
        const error = new Error('Không tìm thấy chủ đề.');
        error.status = 404;
        throw error;
    }

    const topicData = {
        ...payload,
        updatedAt: new Date(),
    };

    await topicRef.update(topicData);
    const updatedSnapshot = await topicRef.get();
    return mapTopicDoc(updatedSnapshot);
};

// Xóa chủ đề
export const deleteTopic = async (courseId, topicId) => {
    const sanitizedCourseId = sanitizeId(courseId);
    const sanitizedTopicId = sanitizeId(topicId);
    if (!sanitizedCourseId || !sanitizedTopicId) throw new Error('Thiếu ID khóa học hoặc ID chủ đề.');

    const topicRef = firestore
        .collection(COURSES_COLLECTION)
        .doc(sanitizedCourseId)
        .collection(TOPICS_COLLECTION)
        .doc(sanitizedTopicId);

    await topicRef.delete();
    return true;
};

// Lấy danh sách chủ đề trong khóa học
export const listTopics = async (courseId) => {
    const sanitizedCourseId = sanitizeId(courseId);
    if (!sanitizedCourseId) throw new Error('Thiếu ID khóa học.');

    const topicsRef = firestore
        .collection(COURSES_COLLECTION)
        .doc(sanitizedCourseId)
        .collection(TOPICS_COLLECTION);

    const snapshot = await topicsRef.orderBy('createdAt', 'desc').get();
    return snapshot.docs.map(mapTopicDoc);
};

// Lấy thông tin 1 chủ đề
export const getTopic = async (courseId, topicId) => {
    const sanitizedCourseId = sanitizeId(courseId);
    const sanitizedTopicId = sanitizeId(topicId);
    if (!sanitizedCourseId || !sanitizedTopicId) throw new Error('Thiếu ID khóa học hoặc ID chủ đề.');

    const topicRef = firestore
        .collection(COURSES_COLLECTION)
        .doc(sanitizedCourseId)
        .collection(TOPICS_COLLECTION)
        .doc(sanitizedTopicId);

    const snapshot = await topicRef.get();
    if (!snapshot.exists) {
        const error = new Error('Không tìm thấy chủ đề.');
        error.status = 404;
        throw error;
    }
    return mapTopicDoc(snapshot);
}

// Kiểm tra trùng tên chủ đề
export const checkDuplicateTopicName = async (courseId, topicName, excludeId = null) => {
    const sanitizedCourseId = sanitizeId(courseId);
    if (!sanitizedCourseId) throw new Error('Thiếu ID khóa học.');

    const nameToCheck = (topicName || '').trim();
    if (!nameToCheck) return false;

    const topicsRef = firestore
        .collection(COURSES_COLLECTION)
        .doc(sanitizedCourseId)
        .collection(TOPICS_COLLECTION)
        .where('topicName', '==', nameToCheck);

    const snapshot = await topicsRef.get();

    if (!snapshot.empty) {
        if (!excludeId) return true;
        // Nếu có excludeId, kiểm tra xem có doc nào KHÁC excludeId mà trùng tên không
        return snapshot.docs.some(doc => doc.id !== excludeId);
    }

    return false;
};

export default {
    createTopic,
    updateTopic,
    deleteTopic,
    listTopics,
    getTopic,
    checkDuplicateTopicName
};
