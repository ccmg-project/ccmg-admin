// Routes quản lý banner
import express from 'express';
import upload from '../middlewares/uploadMiddleware.js';
import authorize from '../middlewares/authorize.js';
import validateRequest from '../middlewares/validateRequest.js';
import { createBannerSchema, updateBannerSchema } from '../validators/adValidator.js';
import {
    createBannerController,
    listBannerController,
    updateBannerController,

    deleteBannerController,
    checkDuplicateTitleController
} from '../controllers/bannerController.js';

const router = express.Router();

// Tất cả các route Banner đều yêu cầu quyền admin
router.use(authorize(['admin']));

// GET /api/banners/check-duplicate - Kiểm tra trùng tiêu đề (Đặt trước /:id)
router.get('/check-duplicate', checkDuplicateTitleController);

// GET /api/banners - Lấy danh sách banner
router.get('/', listBannerController);

// POST /api/banners - Tạo banner mới (có upload ảnh)
// Sử dụng upload.single('image') để xử lý field 'image' trong form-data
router.post('/', upload.single('image'), validateRequest(createBannerSchema), createBannerController);

// PUT /api/banners/:id - Cập nhật banner (có thể upload ảnh mới)
router.put('/:id', upload.single('image'), validateRequest(updateBannerSchema), updateBannerController);

// DELETE /api/banners/:id - Xóa banner
router.delete('/:id', deleteBannerController);

export default router;
