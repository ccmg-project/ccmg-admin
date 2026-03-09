// Controller quản lý chủ đề (topics)
import topicService from '../services/topicService.js';

// Lấy danh sách chủ đề
export const listTopics = async (req, res, next) => {
    try {
        const { category } = req.params;
        const topics = await topicService.listTopics(category);
        res.json(topics);
    } catch (error) {
        next(error);
    }
};

// Lấy thông tin 1 chủ đề
export const getTopic = async (req, res, next) => {
    try {
        const { category, topicId } = req.params;
        const topic = await topicService.getTopic(category, topicId);
        res.json(topic);
    } catch (error) {
        next(error);
    }
};

// Tạo chủ đề mới
export const createTopic = async (req, res, next) => {
    try {
        const { category } = req.params;
        const topic = await topicService.createTopic(category, req.validatedBody);
        res.status(201).json(topic);
    } catch (error) {
        next(error);
    }
};

// Cập nhật chủ đề
export const updateTopic = async (req, res, next) => {
    try {
        const { category, topicId } = req.params;
        const topic = await topicService.updateTopic(category, topicId, req.validatedBody);
        res.json(topic);
    } catch (error) {
        next(error);
    }
};

// Xóa chủ đề
export const deleteTopic = async (req, res, next) => {
    try {
        const { category, topicId } = req.params;
        await topicService.deleteTopic(category, topicId);
        res.status(204).send();
    } catch (error) {
        next(error);
    }
};
// Kiểm tra trùng tên chủ đề
export const checkDuplicateController = async (req, res, next) => {
    try {
        const { category } = req.params;
        const { name, excludeId } = req.query;

        if (!name) {
            return res.status(400).json({ message: 'Missing name parameter' });
        }

        const exists = await topicService.checkDuplicateTopicName(category, name, excludeId);
        res.json({ exists });
    } catch (error) {
        next(error);
    }
};

export default {
    listTopics,
    getTopic,
    createTopic,
    updateTopic,
    deleteTopic,
    checkDuplicateController,
};
