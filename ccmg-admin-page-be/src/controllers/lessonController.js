import httpStatus from 'http-status';
import lessonService from '../services/lesson/lessonService.js';
import { findAdminById } from '../services/auth/authService.js';
import approvalService from '../services/approval/approvalService.js';
import { CHANGE_MODULE, CHANGE_OPERATION } from '../models/ChangeRequest.js';

// Tạo thông tin người tạo yêu cầu duyệt.
const buildRequesterInfo = async (req) => {
    const userId = req.user?.id;
    if (!userId) return null;

    const admin = await findAdminById(userId);
    const username = admin?.username || req.user?.username || '';
    const displayName = admin?.displayName || username;

    return {
        id: userId,
        username,
        displayName,
        roles: Array.isArray(req.user?.roles) ? req.user.roles : [],
    };
};

// Lấy danh sách bài học theo chủ đề.
export const listLessons = async (req, res, next) => {
    try {
        const { category, topicId } = req.params;
        const lessons = await lessonService.listLessons(category, topicId);
        res.json(lessons);
    } catch (error) {
        next(error);
    }
};

// Lấy chi tiết một bài học.
export const getLesson = async (req, res, next) => {
    try {
        const { category, topicId, lessonId } = req.params;
        const lesson = await lessonService.getLesson(category, topicId, lessonId);
        res.json(lesson);
    } catch (error) {
        next(error);
    }
};

// Tạo bài học mới.
export const createLesson = async (req, res, next) => {
    try {
        const { category, topicId } = req.params;
        const payload = req.validatedBody;

        if (approvalService.shouldQueueOperation(CHANGE_MODULE.LESSON)) {
            const requester = await buildRequesterInfo(req);
            const request = await approvalService.createChangeRequest({
                module: CHANGE_MODULE.LESSON,
                operation: CHANGE_OPERATION.CREATE,
                category,
                topicId,
                payload,
                requester,
            });

            return res.status(httpStatus.ACCEPTED).json({
                message: 'Đã tạo bài học trên server test và gửi yêu cầu duyệt đồng bộ production.',
                data: request?.stagingData || null,
                approvalRequest: request,
            });
        }

        const lesson = await lessonService.createLesson(category, topicId, payload);
        return res.status(httpStatus.CREATED).json(lesson);
    } catch (error) {
        next(error);
    }
};

// Cập nhật bài học.
export const updateLesson = async (req, res, next) => {
    try {
        const { category, topicId, lessonId } = req.params;
        const payload = req.validatedBody;

        if (approvalService.shouldQueueOperation(CHANGE_MODULE.LESSON)) {
            const requester = await buildRequesterInfo(req);
            const request = await approvalService.createChangeRequest({
                module: CHANGE_MODULE.LESSON,
                operation: CHANGE_OPERATION.UPDATE,
                category,
                topicId,
                targetId: lessonId,
                payload,
                requester,
            });

            return res.status(httpStatus.ACCEPTED).json({
                message: 'Đã cập nhật bài học trên server test và gửi yêu cầu duyệt đồng bộ production.',
                data: request?.stagingData || null,
                approvalRequest: request,
            });
        }

        const lesson = await lessonService.updateLesson(category, topicId, lessonId, payload);
        return res.json(lesson);
    } catch (error) {
        next(error);
    }
};

// Xóa bài học.
export const deleteLesson = async (req, res, next) => {
    try {
        const { category, topicId, lessonId } = req.params;

        if (approvalService.shouldQueueOperation(CHANGE_MODULE.LESSON)) {
            const requester = await buildRequesterInfo(req);
            const request = await approvalService.createChangeRequest({
                module: CHANGE_MODULE.LESSON,
                operation: CHANGE_OPERATION.DELETE,
                category,
                topicId,
                targetId: lessonId,
                requester,
            });

            return res.status(httpStatus.ACCEPTED).json({
                message: 'Đã xóa bài học trên server test và gửi yêu cầu duyệt đồng bộ production.',
                data: request?.stagingData || null,
                approvalRequest: request,
            });
        }

        await lessonService.deleteLesson(category, topicId, lessonId);
        return res.status(httpStatus.NO_CONTENT).send();
    } catch (error) {
        next(error);
    }
};

export default {
    listLessons,
    getLesson,
    createLesson,
    updateLesson,
    deleteLesson,
};

