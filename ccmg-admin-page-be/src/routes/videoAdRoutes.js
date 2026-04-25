// Routes quản lý video ads
import express from 'express';
import authorize from '../middlewares/authorize.js';
import uploadVideo from '../middlewares/uploadVideoMiddleware.js';
import validateRequest from '../middlewares/validateRequest.js';
import { createVideoAdSchema, updateVideoAdSchema } from '../validators/adValidator.js';
import {
    createVideoAdController,
    listVideoAdController,
    updateVideoAdController,
    deleteVideoAdController,
    checkDuplicateTitleController,
} from '../controllers/videoAdController.js';

const router = express.Router();

// Tất cả route video ads yêu cầu quyền admin
router.use(authorize(['admin']));

// GET /api/video-ads/check-duplicate - kiểm tra trùng tiêu đề
router.get('/check-duplicate', checkDuplicateTitleController);

// GET /api/video-ads - lấy danh sách
router.get('/', listVideoAdController);

// POST /api/video-ads - tạo mới (upload video)
router.post('/', uploadVideo.single('video'), validateRequest(createVideoAdSchema), createVideoAdController);

// PUT /api/video-ads/:id - cập nhật (có thể upload video mới)
router.put('/:id', uploadVideo.single('video'), validateRequest(updateVideoAdSchema), updateVideoAdController);

// DELETE /api/video-ads/:id - xóa
router.delete('/:id', deleteVideoAdController);

export default router;
