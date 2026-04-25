import * as videoAdService from '../services/videoAds/videoAdService.js';
import { findAdminById } from '../services/auth/authService.js';
import approvalService from '../services/approval/approvalService.js';
import { CHANGE_MODULE, CHANGE_OPERATION } from '../models/ChangeRequest.js';

// Chuẩn hóa thông tin người gửi request duyệt để lưu vết thao tác đầy đủ.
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

export const createVideoAdController = async (req, res, next) => {
    try {
        const payload = { ...(req.validatedBody || req.body) };
        if (req.file) {
            payload.videoUrl = await videoAdService.uploadVideoToStorage(req.file);
        }

        if (approvalService.shouldQueueOperation(CHANGE_MODULE.VIDEO_AD)) {
            const requester = await buildRequesterInfo(req);
            const request = await approvalService.createChangeRequest({
                module: CHANGE_MODULE.VIDEO_AD,
                operation: CHANGE_OPERATION.CREATE,
                payload,
                requester,
            });

            return res.status(202).json({
                message: 'Đã tạo video ads trên server test và gửi request duyệt đồng bộ production.',
                data: request?.stagingData || null,
                approvalRequest: request,
            });
        }

        const result = await videoAdService.createVideoAd(payload, null);
        return res.status(201).json(result);
    } catch (error) {
        return next(error);
    }
};

export const listVideoAdController = async (req, res, next) => {
    try {
        const videoAds = await videoAdService.getVideoAds();
        return res.status(200).json(videoAds);
    } catch (error) {
        return next(error);
    }
};

export const updateVideoAdController = async (req, res, next) => {
    try {
        const { id } = req.params;
        const payload = { ...(req.validatedBody || req.body) };
        if (req.file) {
            payload.videoUrl = await videoAdService.uploadVideoToStorage(req.file);
        }

        if (approvalService.shouldQueueOperation(CHANGE_MODULE.VIDEO_AD)) {
            const requester = await buildRequesterInfo(req);
            const request = await approvalService.createChangeRequest({
                module: CHANGE_MODULE.VIDEO_AD,
                operation: CHANGE_OPERATION.UPDATE,
                targetId: id,
                payload,
                requester,
            });

            return res.status(202).json({
                message: 'Đã cập nhật video ads trên server test và gửi request duyệt đồng bộ production.',
                data: request?.stagingData || null,
                approvalRequest: request,
            });
        }

        const result = await videoAdService.updateVideoAd(id, payload, null);
        return res.status(200).json(result);
    } catch (error) {
        return next(error);
    }
};

export const deleteVideoAdController = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (approvalService.shouldQueueOperation(CHANGE_MODULE.VIDEO_AD)) {
            const requester = await buildRequesterInfo(req);
            const request = await approvalService.createChangeRequest({
                module: CHANGE_MODULE.VIDEO_AD,
                operation: CHANGE_OPERATION.DELETE,
                targetId: id,
                requester,
            });

            return res.status(202).json({
                message: 'Đã xóa video ads trên server test và gửi request duyệt đồng bộ production.',
                data: request?.stagingData || null,
                approvalRequest: request,
            });
        }

        await videoAdService.deleteVideoAd(id);
        return res.status(200).json({ message: 'Xóa video ads thành công', id });
    } catch (error) {
        return next(error);
    }
};

export const checkDuplicateTitleController = async (req, res, next) => {
    try {
        const { title, excludeId } = req.query;
        if (!title) {
            return res.status(400).json({ message: 'Thiếu tham số title' });
        }
        const exists = await videoAdService.checkDuplicateTitle(title, excludeId);
        return res.json({ exists });
    } catch (error) {
        return next(error);
    }
};

export default {
    createVideoAdController,
    listVideoAdController,
    updateVideoAdController,
    deleteVideoAdController,
    checkDuplicateTitleController,
};

