import Lesson from '../../models/Lesson.js';

import { normalizeHtmlContent } from '../../utils/textSanitizer.js';

// Làm sạch ID
const sanitizeId = (value) => (typeof value === 'string' || typeof value === 'number' ? value.toString().trim() : '');

const escapeRegex = (str) => {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

const createFlexibleRegex = (str) => {
    const escaped = escapeRegex(str.trim());
    const flexibleSpaces = escaped.replace(/\s+/g, '\\s+');
    return new RegExp(`^${flexibleSpaces}$`, 'i');
};

const mapLessonDoc = (doc) => {
    if (!doc) return null;
    return {
        id: doc.id,
        lessonName: doc.lessonName,
        order: doc.order,
        topicId: doc.topicId?.toString?.() || doc.topicId,
        category: doc.category,
        description: doc.description,
        content: doc.content,
        imageUrl: doc.imageUrl,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
    };
};

// Kiểm tra xem thứ tự có tồn tại trong chủ đề hay không
const checkDuplicateOrder = async (topicId, order, excludeLessonId = null) => {
    const query = { topicId: sanitizeId(topicId), order: parseInt(order) };
    if (excludeLessonId) query._id = { $ne: excludeLessonId };
    const existing = await Lesson.findOne(query);
    return !!existing;
};

// Kiểm tra xem tên bài học có tồn tại trong chủ đề hay không
const checkDuplicateLessonName = async (topicId, lessonName, excludeLessonId = null) => {
    if (!lessonName) return false;
    const regex = createFlexibleRegex(lessonName);
    const query = { topicId: sanitizeId(topicId), lessonName: { $regex: regex } };
    if (excludeLessonId) query._id = { $ne: excludeLessonId };
    const existing = await Lesson.exists(query);
    return !!existing;
};

// Tạo bài học
export const createLesson = async (category, topicId, payload) => {
    const sanitizedCategory = sanitizeId(category);
    const sanitizedTopicId = sanitizeId(topicId);
    if (!sanitizedCategory || !sanitizedTopicId) throw new Error('Thiếu ID khóa học hoặc ID chủ đề.');

    if (payload.lessonName) {
        payload.lessonName = payload.lessonName.trim().replace(/\s+/g, ' ');
        const isDuplicateName = await checkDuplicateLessonName(sanitizedTopicId, payload.lessonName);
        if (isDuplicateName) {
            const error = new Error(`Tên bài học "${payload.lessonName}" đã tồn tại.`);
            error.status = 400;
            throw error;
        }
    }

    if (payload.order === undefined || payload.order === null) {
        const lastLesson = await Lesson.findOne({ topicId: sanitizedTopicId }).sort({ order: -1 });
        payload.order = lastLesson ? (lastLesson.order + 1) : 1;
    }

    const lesson = await Lesson.create({
        ...payload,
        content: normalizeHtmlContent(payload?.content || ''),
        category: sanitizedCategory,
        topicId: sanitizedTopicId
    });

    return mapLessonDoc(lesson);
};

// Cập nhật bài học
export const updateLesson = async (category, topicId, lessonId, payload) => {
    const sanitizedTopicId = sanitizeId(topicId);
    const sanitizedLessonId = sanitizeId(lessonId);

    if (!sanitizedLessonId) throw new Error('Thiếu ID bài học.');

    if (payload.lessonName) {
        payload.lessonName = payload.lessonName.trim().replace(/\s+/g, ' ');
        const isDuplicateName = await checkDuplicateLessonName(sanitizedTopicId, payload.lessonName, sanitizedLessonId);
        if (isDuplicateName) {
            const error = new Error(`Tên bài học "${payload.lessonName}" đã tồn tại.`);
            error.status = 400;
            throw error;
        }
    }

    if (payload.order !== undefined) {
        const isDuplicate = await checkDuplicateOrder(sanitizedTopicId, payload.order, sanitizedLessonId);
        if (isDuplicate) {
            const error = new Error(`Thứ tự ${payload.order} đã được sử dụng bởi bài học khác.`);
            error.status = 400;
            throw error;
        }
    }

    if (Object.prototype.hasOwnProperty.call(payload || {}, 'content')) {
        payload.content = normalizeHtmlContent(payload?.content || '');
    }

    const lesson = await Lesson.findByIdAndUpdate(sanitizedLessonId, payload, { returnDocument: 'after' });

    if (!lesson) {
        const error = new Error('Không tìm thấy bài học.');
        error.status = 404;
        throw error;
    }

    return mapLessonDoc(lesson);
};

// Xóa bài học
export const deleteLesson = async (category, topicId, lessonId) => {
    const sanitizedLessonId = sanitizeId(lessonId);
    if (!sanitizedLessonId) throw new Error('Thiếu ID bài học.');

    await Lesson.findByIdAndDelete(sanitizedLessonId);
    return true;
};

// Danh sách bài học
export const listLessons = async (category, topicId) => {
    const sanitizedTopicId = sanitizeId(topicId);
    if (!sanitizedTopicId) throw new Error('Thiếu ID chủ đề.');

    const lessons = await Lesson.find({ topicId: sanitizedTopicId }).sort({ order: 1 });
    return lessons.map(mapLessonDoc);
};

// Lấy thông tin bài học
export const getLesson = async (category, topicId, lessonId) => {
    const sanitizedLessonId = sanitizeId(lessonId);
    if (!sanitizedLessonId) throw new Error('Thiếu ID bài học.');

    const lesson = await Lesson.findById(sanitizedLessonId);
    if (!lesson) {
        const error = new Error('Không tìm thấy bài học.');
        error.status = 404;
        throw error;
    }
    return mapLessonDoc(lesson);
};

export default {
    createLesson,
    updateLesson,
    deleteLesson,
    listLessons,
    getLesson
};
