// Routes quản lý tin tức & thông báo
import express from 'express';
import validateRequest from '../middlewares/validateRequest.js';
import authorize from '../middlewares/authorize.js';
import {
    createAnnouncementSchema,
    updateAnnouncementSchema,
    reorderAnnouncementsSchema,
} from '../validators/announcementValidator.js';
import {
    createAnnouncementController,
    listAnnouncementController,
    updateAnnouncementController,
    reorderAnnouncementsController,
    deleteAnnouncementController,
    checkDuplicateTitleController,
} from '../controllers/announcementController.js';

const router = express.Router();

const adminOnly = authorize(['admin']);

// GET /api/announcements/check-duplicate - Kiểm tra trùng tiêu đề (Đặt trước các route khác)
router.get('/announcements/check-duplicate', adminOnly, checkDuplicateTitleController);

router.post('/announcements', adminOnly, validateRequest(createAnnouncementSchema), createAnnouncementController);
router.get('/announcements', adminOnly, listAnnouncementController);
router.put('/announcements/reorder', adminOnly, validateRequest(reorderAnnouncementsSchema), reorderAnnouncementsController);
router.put('/announcements/:id', adminOnly, validateRequest(updateAnnouncementSchema), updateAnnouncementController);
router.delete('/announcements/:id', adminOnly, deleteAnnouncementController);

export default router;
