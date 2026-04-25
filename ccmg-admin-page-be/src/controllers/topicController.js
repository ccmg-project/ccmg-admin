import httpStatus from 'http-status';
import topicService from '../services/topic/topicService.js';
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

// Lấy danh sách chủ đề.
export const listTopics = async (req, res, next) => {
    try {
        const { category } = req.params;
        const topics = await topicService.listTopics(category);
        res.json(topics);
    } catch (error) {
        next(error);
    }
};

// Lấy chi tiết một chủ đề.
export const getTopic = async (req, res, next) => {
    try {
        const { category, topicId } = req.params;
        const topic = await topicService.getTopic(category, topicId);
        res.json(topic);
    } catch (error) {
        next(error);
    }
};

// Tạo chủ đề mới.
export const createTopic = async (req, res, next) => {
    try {
        const { category } = req.params;
        const payload = req.validatedBody;

        if (approvalService.shouldQueueOperation(CHANGE_MODULE.TOPIC)) {
            const requester = await buildRequesterInfo(req);
            const request = await approvalService.createChangeRequest({
                module: CHANGE_MODULE.TOPIC,
                operation: CHANGE_OPERATION.CREATE,
                category,
                payload,
                requester,
            });

            return res.status(httpStatus.ACCEPTED).json({
                message: 'Đã tạo chủ đề trên server test và gửi yêu cầu duyệt đồng bộ production.',
                data: request?.stagingData || null,
                approvalRequest: request,
            });
        }

        const topic = await topicService.createTopic(category, payload);
        return res.status(httpStatus.CREATED).json(topic);
    } catch (error) {
        next(error);
    }
};

// Cập nhật chủ đề.
export const updateTopic = async (req, res, next) => {
    try {
        const { category, topicId } = req.params;
        const payload = req.validatedBody;

        if (approvalService.shouldQueueOperation(CHANGE_MODULE.TOPIC)) {
            const requester = await buildRequesterInfo(req);
            const request = await approvalService.createChangeRequest({
                module: CHANGE_MODULE.TOPIC,
                operation: CHANGE_OPERATION.UPDATE,
                category,
                targetId: topicId,
                payload,
                requester,
            });

            return res.status(httpStatus.ACCEPTED).json({
                message: 'Đã cập nhật chủ đề trên server test và gửi yêu cầu duyệt đồng bộ production.',
                data: request?.stagingData || null,
                approvalRequest: request,
            });
        }

        const topic = await topicService.updateTopic(category, topicId, payload);
        return res.json(topic);
    } catch (error) {
        next(error);
    }
};

// Xóa chủ đề.
export const deleteTopic = async (req, res, next) => {
    try {
        const { category, topicId } = req.params;

        if (approvalService.shouldQueueOperation(CHANGE_MODULE.TOPIC)) {
            const requester = await buildRequesterInfo(req);
            const request = await approvalService.createChangeRequest({
                module: CHANGE_MODULE.TOPIC,
                operation: CHANGE_OPERATION.DELETE,
                category,
                targetId: topicId,
                requester,
            });

            return res.status(httpStatus.ACCEPTED).json({
                message: 'Đã xóa chủ đề trên server test và gửi yêu cầu duyệt đồng bộ production.',
                data: request?.stagingData || null,
                approvalRequest: request,
            });
        }

        await topicService.deleteTopic(category, topicId);
        return res.status(httpStatus.NO_CONTENT).send();
    } catch (error) {
        next(error);
    }
};

// Kiểm tra trùng tên chủ đề.
export const checkDuplicateController = async (req, res, next) => {
    try {
        const { category } = req.params;
        const { name, excludeId } = req.query;

        if (!name) {
            return res.status(httpStatus.BAD_REQUEST).json({ message: 'Thiếu tham số name.' });
        }

        const exists = await topicService.checkDuplicateTopicName(category, name, excludeId);
        return res.json({ exists });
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

