// Routes quản lý tin tức & thông báo
import express from 'express';
import validateRequest from '../middlewares/validateRequest.js';
import { createAnnouncementSchema, updateAnnouncementSchema } from '../validators/announcementValidator.js';
import {
    createAnnouncementController,
    listAnnouncementController,
    updateAnnouncementController,
    deleteAnnouncementController,
} from '../controllers/announcementController.js';

const router = express.Router();

router.post('/announcements', validateRequest(createAnnouncementSchema), createAnnouncementController);
router.get('/announcements', listAnnouncementController);
router.put('/announcements/:id', validateRequest(updateAnnouncementSchema), updateAnnouncementController);
router.delete('/announcements/:id', deleteAnnouncementController);

export default router;
