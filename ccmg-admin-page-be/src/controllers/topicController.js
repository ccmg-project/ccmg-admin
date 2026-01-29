// Controller quản lý chủ đề (topics)
import topicService from '../services/topicService.js';

// Lấy danh sách chủ đề
export const listTopics = async (req, res, next) => {
    try {
        const { courseId } = req.params;
        const topics = await topicService.listTopics(courseId);
        res.json(topics);
    } catch (error) {
        next(error);
    }
};

// Lấy thông tin 1 chủ đề
export const getTopic = async (req, res, next) => {
    try {
        const { courseId, topicId } = req.params;
        const topic = await topicService.getTopic(courseId, topicId);
        res.json(topic);
    } catch (error) {
        next(error);
    }
};

// Tạo chủ đề mới
export const createTopic = async (req, res, next) => {
    try {
        const { courseId } = req.params;
        const topic = await topicService.createTopic(courseId, req.validatedBody);
        res.status(201).json(topic);
    } catch (error) {
        next(error);
    }
};

// Cập nhật chủ đề
export const updateTopic = async (req, res, next) => {
    try {
        const { courseId, topicId } = req.params;
        const topic = await topicService.updateTopic(courseId, topicId, req.validatedBody);
        res.json(topic);
    } catch (error) {
        next(error);
    }
};

// Xóa chủ đề
export const deleteTopic = async (req, res, next) => {
    try {
        const { courseId, topicId } = req.params;
        await topicService.deleteTopic(courseId, topicId);
        res.status(204).send();
    } catch (error) {
        next(error);
    }
};
