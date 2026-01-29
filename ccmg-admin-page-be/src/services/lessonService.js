// Service quản lý bài học (lessons) trong chủ đề
import { getFirestore } from '../config/firebase.js';

const firestore = getFirestore();
const COURSES_COLLECTION = 'courses';
const TOPICS_COLLECTION = 'topics';
const LESSONS_COLLECTION = 'lessons';

// Làm sạch ID
const sanitizeId = (value) => (typeof value === 'string' || typeof value === 'number' ? value.toString().trim() : '');

// Map document Firestore thành object lesson
const mapLessonDoc = (doc) => {
    if (!doc.exists) return null;
    const data = doc.data();
    return {
        id: doc.id,
        ...data,
        createdAt: doc.createTime ? doc.createTime.toDate() : (data.createdAt?.toDate ? data.createdAt.toDate() : data.createdAt),
        updatedAt: doc.updateTime ? doc.updateTime.toDate() : (data.updatedAt?.toDate ? data.updatedAt.toDate() : data.updatedAt),
    };
};

// Kiểm tra trùng thứ tự bài học
const checkDuplicateOrder = async (courseId, topicId, order, excludeLessonId = null) => {
    const lessonsRef = firestore
        .collection(COURSES_COLLECTION)
        .doc(sanitizeId(courseId))
        .collection(TOPICS_COLLECTION)
        .doc(sanitizeId(topicId))
        .collection(LESSONS_COLLECTION);

    const snapshot = await lessonsRef.where('order', '==', parseInt(order)).get();

    if (!snapshot.empty) {
        if (!excludeLessonId || snapshot.docs[0].id !== excludeLessonId) {
            return true;
        }
    }
    return false;
};

// Kiểm tra trùng tên bài học
const checkDuplicateLessonName = async (courseId, topicId, lessonName, excludeLessonId = null) => {
    const lessonsRef = firestore
        .collection(COURSES_COLLECTION)
        .doc(sanitizeId(courseId))
        .collection(TOPICS_COLLECTION)
        .doc(sanitizeId(topicId))
        .collection(LESSONS_COLLECTION);

    const snapshot = await lessonsRef.where('lessonName', '==', lessonName.trim()).get();

    if (!snapshot.empty) {
        if (!excludeLessonId || snapshot.docs[0].id !== excludeLessonId) {
            return true;
        }
    }
    return false;
};

// Tạo bài học mới
export const createLesson = async (courseId, topicId, payload) => {
    const sanitizedCourseId = sanitizeId(courseId);
    const sanitizedTopicId = sanitizeId(topicId);
    if (!sanitizedCourseId || !sanitizedTopicId) throw new Error('Thiếu ID khóa học hoặc ID chủ đề.');

    // Kiểm tra tên bài học trùng
    if (payload.lessonName) {
        const isDuplicateName = await checkDuplicateLessonName(sanitizedCourseId, sanitizedTopicId, payload.lessonName);
        if (isDuplicateName) {
            const error = new Error(`Tên bài học "${payload.lessonName}" đã tồn tại.`);
            error.status = 400;
            throw error;
        }
    }

    const lessonRef = firestore
        .collection(COURSES_COLLECTION)
        .doc(sanitizedCourseId)
        .collection(TOPICS_COLLECTION)
        .doc(sanitizedTopicId)
        .collection(LESSONS_COLLECTION)
        .doc();

    // Tự động tính order nếu không truyền
    if (payload.order === undefined || payload.order === null) {
        const lessonsRef = firestore
            .collection(COURSES_COLLECTION)
            .doc(sanitizedCourseId)
            .collection(TOPICS_COLLECTION)
            .doc(sanitizedTopicId)
            .collection(LESSONS_COLLECTION);
        const snapshot = await lessonsRef.orderBy('order', 'desc').limit(1).get();
        if (!snapshot.empty) {
            const lastLesson = snapshot.docs[0].data();
            payload.order = (lastLesson.order || 0) + 1;
        } else {
            payload.order = 1;
        }
    }

    const now = new Date();
    const lessonData = {
        ...payload,
        createdAt: now,
        updatedAt: now,
    };

    await lessonRef.set(lessonData);
    const snapshot = await lessonRef.get();
    return mapLessonDoc(snapshot);
};

// Cập nhật bài học
export const updateLesson = async (courseId, topicId, lessonId, payload) => {
    const sanitizedCourseId = sanitizeId(courseId);
    const sanitizedTopicId = sanitizeId(topicId);
    const sanitizedLessonId = sanitizeId(lessonId);

    if (!sanitizedCourseId || !sanitizedTopicId || !sanitizedLessonId) {
        throw new Error('Thiếu ID khóa học, ID chủ đề hoặc ID bài học.');
    }

    const lessonRef = firestore
        .collection(COURSES_COLLECTION)
        .doc(sanitizedCourseId)
        .collection(TOPICS_COLLECTION)
        .doc(sanitizedTopicId)
        .collection(LESSONS_COLLECTION)
        .doc(sanitizedLessonId);

    const snapshot = await lessonRef.get();
    if (!snapshot.exists) {
        const error = new Error('Không tìm thấy bài học.');
        error.status = 404;
        throw error;
    }

    // Kiểm tra tên bài học trùng
    if (payload.lessonName) {
        const isDuplicateName = await checkDuplicateLessonName(sanitizedCourseId, sanitizedTopicId, payload.lessonName, sanitizedLessonId);
        if (isDuplicateName) {
            const error = new Error(`Tên bài học "${payload.lessonName}" đã tồn tại.`);
            error.status = 400;
            throw error;
        }
    }

    // Kiểm tra thứ tự trùng
    if (payload.order !== undefined) {
        const isDuplicate = await checkDuplicateOrder(sanitizedCourseId, sanitizedTopicId, payload.order, sanitizedLessonId);
        if (isDuplicate) {
            const error = new Error(`Thứ tự ${payload.order} đã được sử dụng bởi bài học khác.`);
            error.status = 400;
            throw error;
        }
    }

    const lessonData = {
        ...payload,
        updatedAt: new Date(),
    };

    await lessonRef.update(lessonData);
    const updatedSnapshot = await lessonRef.get();
    return mapLessonDoc(updatedSnapshot);
};

// Xóa bài học
export const deleteLesson = async (courseId, topicId, lessonId) => {
    const sanitizedCourseId = sanitizeId(courseId);
    const sanitizedTopicId = sanitizeId(topicId);
    const sanitizedLessonId = sanitizeId(lessonId);

    if (!sanitizedCourseId || !sanitizedTopicId || !sanitizedLessonId) {
        throw new Error('Thiếu ID khóa học, ID chủ đề hoặc ID bài học.');
    }

    const lessonRef = firestore
        .collection(COURSES_COLLECTION)
        .doc(sanitizedCourseId)
        .collection(TOPICS_COLLECTION)
        .doc(sanitizedTopicId)
        .collection(LESSONS_COLLECTION)
        .doc(sanitizedLessonId);

    await lessonRef.delete();
    return true;
};

// Lấy danh sách bài học theo thứ tự
export const listLessons = async (courseId, topicId) => {
    const sanitizedCourseId = sanitizeId(courseId);
    const sanitizedTopicId = sanitizeId(topicId);

    if (!sanitizedCourseId || !sanitizedTopicId) throw new Error('Thiếu ID khóa học hoặc ID chủ đề.');

    const lessonsRef = firestore
        .collection(COURSES_COLLECTION)
        .doc(sanitizedCourseId)
        .collection(TOPICS_COLLECTION)
        .doc(sanitizedTopicId)
        .collection(LESSONS_COLLECTION);

    const snapshot = await lessonsRef.orderBy('order', 'asc').get();
    return snapshot.docs.map(mapLessonDoc);
};

// Lấy thông tin 1 bài học
export const getLesson = async (courseId, topicId, lessonId) => {
    const sanitizedCourseId = sanitizeId(courseId);
    const sanitizedTopicId = sanitizeId(topicId);
    const sanitizedLessonId = sanitizeId(lessonId);

    if (!sanitizedCourseId || !sanitizedTopicId || !sanitizedLessonId) {
        throw new Error('Thiếu ID khóa học, ID chủ đề hoặc ID bài học.');
    }

    const lessonRef = firestore
        .collection(COURSES_COLLECTION)
        .doc(sanitizedCourseId)
        .collection(TOPICS_COLLECTION)
        .doc(sanitizedTopicId)
        .collection(LESSONS_COLLECTION)
        .doc(sanitizedLessonId);

    const snapshot = await lessonRef.get();
    if (!snapshot.exists) {
        const error = new Error('Không tìm thấy bài học.');
        error.status = 404;
        throw error;
    }
    return mapLessonDoc(snapshot);
};

export default {
    createLesson,
    updateLesson,
    deleteLesson,
    listLessons,
    getLesson
};
