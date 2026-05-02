import Topic from '../../models/Topic.js';

import Lesson from '../../models/Lesson.js';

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

const mapTopicDoc = (doc) => {
    if (!doc) return null;
    return {
        id: doc.id,
        topicName: doc.topicName,
        category: doc.category,
        description: doc.description,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
    };
};

// Tạo chủ đề
export const createTopic = async (category, payload) => {
    const sanitizedCategory = sanitizeId(category);
    if (!sanitizedCategory) throw new Error('Thiếu ID khóa học.');

    if (payload.topicName) {
        payload.topicName = payload.topicName.trim().replace(/\s+/g, ' ');
    }

    const topic = await Topic.create({
        ...payload,
        category: sanitizedCategory
    });

    return mapTopicDoc(topic);
};

// Cập nhật chủ đề
export const updateTopic = async (category, topicId, payload) => {
    const sanitizedTopicId = sanitizeId(topicId);
    if (!sanitizedTopicId) throw new Error('Thiếu ID khóa học hoặc ID chủ đề.');

    if (payload.topicName) {
        payload.topicName = payload.topicName.trim().replace(/\s+/g, ' ');
    }

    const topic = await Topic.findByIdAndUpdate(sanitizedTopicId, payload, { returnDocument: 'after' });

    if (!topic) {
        const error = new Error('Không tìm thấy chủ đề.');
        error.status = 404;
        throw error;
    }

    return mapTopicDoc(topic);
};

// Xóa chủ đề
export const deleteTopic = async (category, topicId) => {
    const sanitizedTopicId = sanitizeId(topicId);
    if (!sanitizedTopicId) throw new Error('Thiếu ID chủ đề.');

    // Xóa toàn bộ bài học thuộc chủ đề trước để tránh tạo dữ liệu mồ côi.
    await Lesson.deleteMany({ topicId: sanitizedTopicId });
    await Topic.findByIdAndDelete(sanitizedTopicId);

    return true;
};

// Danh sách chủ đề
export const listTopics = async (category) => {
    const sanitizedCategory = sanitizeId(category);
    if (!sanitizedCategory) throw new Error('Thiếu ID khóa học.');

    const topics = await Topic.find({ category: sanitizedCategory }).sort({ createdAt: -1 });
    return topics.map(mapTopicDoc);
};

// Lấy thông tin chủ đề
export const getTopic = async (category, topicId) => {
    const sanitizedTopicId = sanitizeId(topicId);
    if (!sanitizedTopicId) throw new Error('Thiếu ID chủ đề.');

    const topic = await Topic.findById(sanitizedTopicId);
    if (!topic) {
        const error = new Error('Không tìm thấy chủ đề.');
        error.status = 404;
        throw error;
    }
    return mapTopicDoc(topic);
};

// Kiểm tra xem tên chủ đề có tồn tại trong danh mục hay không
export const checkDuplicateTopicName = async (category, topicName, excludeId = null) => {
    const sanitizedCategory = sanitizeId(category);
    if (!sanitizedCategory) throw new Error('Thiếu ID khóa học.');

    if (!topicName) return false;
    const regex = createFlexibleRegex(topicName);

    const query = { category: sanitizedCategory, topicName: { $regex: regex } };
    if (excludeId) {
        query._id = { $ne: excludeId };
    }

    const exists = await Topic.exists(query);
    return Boolean(exists);
};

export default {
    createTopic,
    updateTopic,
    deleteTopic,
    listTopics,
    getTopic,
    checkDuplicateTopicName
};
