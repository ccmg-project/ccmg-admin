// Controller quản lý tin tức & thông báo
import httpStatus from 'http-status';
import {
    createAnnouncement,
    listAnnouncements,
    updateAnnouncement,
    reorderAnnouncementPriorities,
    deleteAnnouncement,
    checkDuplicateTitle,
} from '../services/announcement/announcementService.js';
import { findAdminById } from '../services/auth/authService.js';
import approvalService from '../services/approval/approvalService.js';
import { CHANGE_MODULE, CHANGE_OPERATION } from '../models/ChangeRequest.js';

// Tạo thông tin người tạo request duyệt announcement.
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

// Tạo thông báo mới.
export const createAnnouncementController = async (req, res, next) => {
    try {
        const payload = req.validatedBody;

        if (approvalService.shouldQueueOperation(CHANGE_MODULE.ANNOUNCEMENT)) {
            const requester = await buildRequesterInfo(req);
            const request = await approvalService.createChangeRequest({
                module: CHANGE_MODULE.ANNOUNCEMENT,
                operation: CHANGE_OPERATION.CREATE,
                payload,
                requester,
            });

            return res.status(httpStatus.ACCEPTED).json({
                message: 'Đã tạo thông báo trên server test và gửi request duyệt đồng bộ production.',
                data: request?.stagingData || null,
                approvalRequest: request,
            });
        }

        const announcement = await createAnnouncement(payload);

        return res.status(httpStatus.CREATED).json({
            message: 'Tạo thông báo thành công.',
            data: announcement,
        });
    } catch (error) {
        return next(error);
    }
};

// Lấy danh sách thông báo.
export const listAnnouncementController = async (req, res, next) => {
    try {
        const { status } = req.query; // 'active' | 'expired'
        const announcements = await listAnnouncements({ status });

        return res.json({ data: announcements });
    } catch (error) {
        return next(error);
    }
};

// Cập nhật thông báo.
export const updateAnnouncementController = async (req, res, next) => {
    try {
        const { id } = req.params;
        const payload = req.validatedBody;

        if (approvalService.shouldQueueOperation(CHANGE_MODULE.ANNOUNCEMENT)) {
            const requester = await buildRequesterInfo(req);
            const request = await approvalService.createChangeRequest({
                module: CHANGE_MODULE.ANNOUNCEMENT,
                operation: CHANGE_OPERATION.UPDATE,
                targetId: id,
                payload,
                requester,
            });

            return res.status(httpStatus.ACCEPTED).json({
                message: 'Đã cập nhật thông báo trên server test và gửi request duyệt đồng bộ production.',
                data: request?.stagingData || null,
                approvalRequest: request,
            });
        }

        const announcement = await updateAnnouncement(id, payload);

        return res.json({
            message: 'Cập nhật thông báo thành công.',
            data: announcement,
        });
    } catch (error) {
        return next(error);
    }
};

// Cập nhật thứ tự ưu tiên nhiều thông báo trong một lần thao tác.
export const reorderAnnouncementsController = async (req, res, next) => {
    try {
        const payload = req.validatedBody;
        const priorityUpdates = Array.isArray(payload?.updates) ? payload.updates : [];

        if (approvalService.shouldQueueOperation(CHANGE_MODULE.ANNOUNCEMENT)) {
            const requester = await buildRequesterInfo(req);
            const request = await approvalService.createChangeRequest({
                module: CHANGE_MODULE.ANNOUNCEMENT,
                operation: CHANGE_OPERATION.UPDATE,
                payload: { priorityUpdates },
                requester,
            });

            return res.status(httpStatus.ACCEPTED).json({
                message: 'Đã lưu thứ tự mới trên server test và gửi 1 request duyệt đồng bộ production.',
                data: request?.stagingData || null,
                approvalRequest: request,
            });
        }

        const result = await reorderAnnouncementPriorities(priorityUpdates);
        return res.json({
            message: 'Đã lưu thứ tự ưu tiên thông báo.',
            data: result,
        });
    } catch (error) {
        return next(error);
    }
};

// Xóa thông báo.
export const deleteAnnouncementController = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (approvalService.shouldQueueOperation(CHANGE_MODULE.ANNOUNCEMENT)) {
            const requester = await buildRequesterInfo(req);
            const request = await approvalService.createChangeRequest({
                module: CHANGE_MODULE.ANNOUNCEMENT,
                operation: CHANGE_OPERATION.DELETE,
                targetId: id,
                requester,
            });

            return res.status(httpStatus.ACCEPTED).json({
                message: 'Đã xóa thông báo trên server test và gửi request duyệt đồng bộ production.',
                data: request?.stagingData || null,
                approvalRequest: request,
            });
        }

        await deleteAnnouncement(id);

        return res.status(httpStatus.NO_CONTENT).send();
    } catch (error) {
        return next(error);
    }
};

// Kiểm tra trùng tiêu đề.
export const checkDuplicateTitleController = async (req, res, next) => {
    try {
        const { title, excludeId } = req.query;
        if (!title) {
            return res.status(400).json({ message: 'Missing title parameter' });
        }
        const exists = await checkDuplicateTitle(title, excludeId);
        return res.json({ exists });
    } catch (error) {
        return next(error);
    }
};

export default {
    createAnnouncementController,
    listAnnouncementController,
    updateAnnouncementController,
    reorderAnnouncementsController,
    deleteAnnouncementController,
    checkDuplicateTitleController,
};

