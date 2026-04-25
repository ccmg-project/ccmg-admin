import * as bannerService from '../services/banner/bannerService.js';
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

export const createBannerController = async (req, res, next) => {
    try {
        const payload = { ...(req.validatedBody || req.body) };
        if (req.file) {
            payload.imageUrl = await bannerService.uploadImageToStorage(req.file);
        }

        if (approvalService.shouldQueueOperation(CHANGE_MODULE.BANNER)) {
            const requester = await buildRequesterInfo(req);
            const request = await approvalService.createChangeRequest({
                module: CHANGE_MODULE.BANNER,
                operation: CHANGE_OPERATION.CREATE,
                payload,
                requester,
            });

            return res.status(202).json({
                message: 'Đã tạo banner trên server test và gửi request duyệt đồng bộ production.',
                data: request?.stagingData || null,
                approvalRequest: request,
            });
        }

        const result = await bannerService.createBanner(payload, null);
        return res.status(201).json(result);
    } catch (error) {
        return next(error);
    }
};

export const listBannerController = async (req, res, next) => {
    try {
        const banners = await bannerService.getBanners();
        return res.status(200).json(banners);
    } catch (error) {
        return next(error);
    }
};

export const updateBannerController = async (req, res, next) => {
    try {
        const { id } = req.params;
        const payload = { ...(req.validatedBody || req.body) };
        if (req.file) {
            payload.imageUrl = await bannerService.uploadImageToStorage(req.file);
        }

        if (approvalService.shouldQueueOperation(CHANGE_MODULE.BANNER)) {
            const requester = await buildRequesterInfo(req);
            const request = await approvalService.createChangeRequest({
                module: CHANGE_MODULE.BANNER,
                operation: CHANGE_OPERATION.UPDATE,
                targetId: id,
                payload,
                requester,
            });

            return res.status(202).json({
                message: 'Đã cập nhật banner trên server test và gửi request duyệt đồng bộ production.',
                data: request?.stagingData || null,
                approvalRequest: request,
            });
        }

        const result = await bannerService.updateBanner(id, payload, null);
        return res.status(200).json(result);
    } catch (error) {
        return next(error);
    }
};

export const deleteBannerController = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (approvalService.shouldQueueOperation(CHANGE_MODULE.BANNER)) {
            const requester = await buildRequesterInfo(req);
            const request = await approvalService.createChangeRequest({
                module: CHANGE_MODULE.BANNER,
                operation: CHANGE_OPERATION.DELETE,
                targetId: id,
                requester,
            });

            return res.status(202).json({
                message: 'Đã xóa banner trên server test và gửi request duyệt đồng bộ production.',
                data: request?.stagingData || null,
                approvalRequest: request,
            });
        }

        await bannerService.deleteBanner(id);
        return res.status(200).json({ message: 'Xóa banner thành công', id });
    } catch (error) {
        return next(error);
    }
};

export const checkDuplicateTitleController = async (req, res, next) => {
    try {
        const { title, excludeId } = req.query;
        if (!title) {
            return res.status(400).json({ message: 'Missing title parameter' });
        }
        const exists = await bannerService.checkDuplicateTitle(title, excludeId);
        return res.json({ exists });
    } catch (error) {
        return next(error);
    }
};

