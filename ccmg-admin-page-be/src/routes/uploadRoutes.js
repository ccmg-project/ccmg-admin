import express from 'express';
import upload from '../middlewares/uploadMiddleware.js';
import authorize from '../middlewares/authorize.js';
import { uploadEditorImageController } from '../controllers/uploadController.js';

const router = express.Router();

router.use(authorize(['admin']));

// POST /api/upload/image -> Upload ảnh tĩnh cho editor (Quill)
router.post('/image', upload.single('image'), uploadEditorImageController);

export default router;
