// Controller quản lý tin tức & thông báo
import httpStatus from 'http-status';
import {
    createAnnouncement,
    listAnnouncements,
    updateAnnouncement,
    deleteAnnouncement,
    checkDuplicateTitle,
} from '../services/announcementService.js';

// Tạo thông báo mới
export const createAnnouncementController = async (req, res, next) => {
    try {
        const payload = req.validatedBody;
        const announcement = await createAnnouncement(payload);

        res.status(httpStatus.CREATED).json({
            message: 'Tạo thông báo thành công.',
            data: announcement,
        });
    } catch (error) {
        next(error);
    }
};

// Lấy danh sách thông báo
export const listAnnouncementController = async (req, res, next) => {
    try {
        const { status } = req.query; // 'active' | 'expired'
        const announcements = await listAnnouncements({ status });

        res.json({ data: announcements });
    } catch (error) {
        next(error);
    }
};

// Cập nhật thông báo
export const updateAnnouncementController = async (req, res, next) => {
    try {
        const { id } = req.params;
        const payload = req.validatedBody;
        const announcement = await updateAnnouncement(id, payload);

        res.json({
            message: 'Cập nhật thông báo thành công.',
            data: announcement,
        });
    } catch (error) {
        next(error);
    }
};

// Xóa thông báo
export const deleteAnnouncementController = async (req, res, next) => {
    try {
        const { id } = req.params;
        await deleteAnnouncement(id);

        res.status(httpStatus.NO_CONTENT).send();
    } catch (error) {
        next(error);
    }
};

// Kiểm tra trùng tiêu đề
export const checkDuplicateTitleController = async (req, res, next) => {
    try {
        const { title, excludeId } = req.query;
        if (!title) {
            return res.status(400).json({ message: 'Missing title parameter' });
        }
        const exists = await checkDuplicateTitle(title, excludeId);
        res.json({ exists });
    } catch (error) {
        next(error);
    }
};

export default {
    createAnnouncementController,
    listAnnouncementController,
    updateAnnouncementController,
    deleteAnnouncementController,
    checkDuplicateTitleController,
};
