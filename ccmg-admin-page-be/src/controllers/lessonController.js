// Controller quản lý bài học (lessons)
import lessonService from '../services/lessonService.js';

// Lấy danh sách bài học
export const listLessons = async (req, res, next) => {
    try {
        const { category, topicId } = req.params;
        const lessons = await lessonService.listLessons(category, topicId);
        res.json(lessons);
    } catch (error) {
        next(error);
    }
};

// Lấy thông tin 1 bài học
export const getLesson = async (req, res, next) => {
    try {
        const { category, topicId, lessonId } = req.params;
        const lesson = await lessonService.getLesson(category, topicId, lessonId);
        res.json(lesson);
    } catch (error) {
        next(error);
    }
};

// Tạo bài học mới
export const createLesson = async (req, res, next) => {
    try {
        const { category, topicId } = req.params;
        const lesson = await lessonService.createLesson(category, topicId, req.validatedBody);
        res.status(201).json(lesson);
    } catch (error) {
        next(error);
    }
};

// Cập nhật bài học
export const updateLesson = async (req, res, next) => {
    try {
        const { category, topicId, lessonId } = req.params;
        const lesson = await lessonService.updateLesson(category, topicId, lessonId, req.validatedBody);
        res.json(lesson);
    } catch (error) {
        next(error);
    }
};

// Xóa bài học
export const deleteLesson = async (req, res, next) => {
    try {
        const { category, topicId, lessonId } = req.params;
        await lessonService.deleteLesson(category, topicId, lessonId);
        res.status(204).send();
    } catch (error) {
        next(error);
    }
};
