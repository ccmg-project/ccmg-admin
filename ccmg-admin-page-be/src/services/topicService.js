import Topic from '../models/Topic.js';

// Làm sạch ID
const sanitizeId = (value) => (typeof value === 'string' || typeof value === 'number' ? value.toString().trim() : '');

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

    const topic = await Topic.findByIdAndUpdate(sanitizedTopicId, payload, { new: true });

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

    const nameToCheck = (topicName || '').trim();
    if (!nameToCheck) return false;

    const query = { category: sanitizedCategory, topicName: nameToCheck };
    if (excludeId) {
        query._id = { $ne: excludeId };
    }

    const topic = await Topic.findOne(query);
    return !!topic;
};

export default {
    createTopic,
    updateTopic,
    deleteTopic,
    listTopics,
    getTopic,
    checkDuplicateTopicName
};
