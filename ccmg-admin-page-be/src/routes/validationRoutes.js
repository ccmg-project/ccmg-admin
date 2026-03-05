// Routes kiểm tra trùng lặp nội dung câu hỏi
import { Router } from 'express';
import { checkDuplicate } from '../controllers/validationController.js';
import authorize from '../middlewares/authorize.js';

const router = Router();

router.post('/check-duplicate', authorize(['admin', 'law']), checkDuplicate);

export default router;
