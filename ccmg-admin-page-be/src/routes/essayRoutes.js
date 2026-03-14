// Routes quản lý câu hỏi tự luận
import { Router } from 'express';
import { createEssay, updateEssay, listEssays, getEssayById, deleteEssay, checkUsage } from '../controllers/essayController.js';
import validateRequest from '../middlewares/validateRequest.js';
import authorize from '../middlewares/authorize.js';
import { createEssaySchema } from '../validators/essayValidator.js';

const router = Router();

const authLaw = authorize(['admin', 'law']);

router.get('/essays', authLaw, listEssays);
router.get('/essays/:id', authLaw, getEssayById);
router.post('/essays', authLaw, validateRequest(createEssaySchema), createEssay);
router.put('/essays/:id', authLaw, validateRequest(createEssaySchema), updateEssay);
router.get('/essays/:id/usage', authLaw, checkUsage);
router.delete('/essays/:id', authLaw, deleteEssay);

export default router;
