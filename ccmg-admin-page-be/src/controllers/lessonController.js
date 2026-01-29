// Controller quản lý bài học (lessons)
import lessonService from '../services/lessonService.js';

// Lấy danh sách bài học
export const listLessons = async (req, res, next) => {
    try {
        const { courseId, topicId } = req.params;
        const lessons = await lessonService.listLessons(courseId, topicId);
        res.json(lessons);
    } catch (error) {
        next(error);
    }
};

// Lấy thông tin 1 bài học
export const getLesson = async (req, res, next) => {
    try {
        const { courseId, topicId, lessonId } = req.params;
        const lesson = await lessonService.getLesson(courseId, topicId, lessonId);
        res.json(lesson);
    } catch (error) {
        next(error);
    }
};

// Tạo bài học mới
export const createLesson = async (req, res, next) => {
    try {
        const { courseId, topicId } = req.params;
        const lesson = await lessonService.createLesson(courseId, topicId, req.validatedBody);
        res.status(201).json(lesson);
    } catch (error) {
        next(error);
    }
};

// Cập nhật bài học
export const updateLesson = async (req, res, next) => {
    try {
        const { courseId, topicId, lessonId } = req.params;
        const lesson = await lessonService.updateLesson(courseId, topicId, lessonId, req.validatedBody);
        res.json(lesson);
    } catch (error) {
        next(error);
    }
};

// Xóa bài học
export const deleteLesson = async (req, res, next) => {
    try {
        const { courseId, topicId, lessonId } = req.params;
        await lessonService.deleteLesson(courseId, topicId, lessonId);
        res.status(204).send();
    } catch (error) {
        next(error);
    }
};
