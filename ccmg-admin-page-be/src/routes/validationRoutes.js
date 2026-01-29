// Routes kiểm tra trùng lặp nội dung câu hỏi
import { Router } from 'express';
import { checkDuplicate } from '../controllers/validationController.js';

const router = Router();

router.post('/check-duplicate', checkDuplicate);

export default router;
