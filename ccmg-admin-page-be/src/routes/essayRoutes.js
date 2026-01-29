// Routes quản lý câu hỏi tự luận
import { Router } from 'express';
import { createEssay, listEssays, deleteEssay } from '../controllers/essayController.js';
import validateRequest from '../middlewares/validateRequest.js';
import { createEssaySchema } from '../validators/essayValidator.js';

const router = Router();

router.get('/essays', listEssays);
router.post('/essays', validateRequest(createEssaySchema), createEssay);
router.delete('/essays/:id', deleteEssay);

export default router;
