// Routes quản lý tin tức & thông báo
import express from 'express';
import validateRequest from '../middlewares/validateRequest.js';
import { createAnnouncementSchema, updateAnnouncementSchema } from '../validators/announcementValidator.js';
import {
    createAnnouncementController,
    listAnnouncementController,
    updateAnnouncementController,
    deleteAnnouncementController,
    checkDuplicateTitleController,
} from '../controllers/announcementController.js';

const router = express.Router();

// GET /api/announcements/check-duplicate - Kiểm tra trùng tiêu đề (Đặt trước các route khác)
router.get('/announcements/check-duplicate', checkDuplicateTitleController);

router.post('/announcements', validateRequest(createAnnouncementSchema), createAnnouncementController);
router.get('/announcements', listAnnouncementController);
router.put('/announcements/:id', validateRequest(updateAnnouncementSchema), updateAnnouncementController);
router.delete('/announcements/:id', deleteAnnouncementController);

export default router;
