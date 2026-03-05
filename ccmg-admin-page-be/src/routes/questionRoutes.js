// Routes quản lý câu hỏi trắc nghiệm
import { Router } from 'express';
import {
  createMultipleChoiceQuestion,
  updateMultipleChoiceQuestion,
  deleteQuestion,
  listQuestions,
  checkQuestionsExistence,
  checkUsage,
} from '../controllers/questionController.js';
import validateRequest from '../middlewares/validateRequest.js';
import authorize from '../middlewares/authorize.js';
import { createQuestionSchema } from '../validators/questionValidator.js';

const router = Router();

const authLaw = authorize(['admin', 'law']);

router.get('/courses/:courseId/questions', authLaw, listQuestions);

router.post(
  '/courses/:courseId/questions',
  authLaw,
  validateRequest(createQuestionSchema),
  createMultipleChoiceQuestion
);

router.put(
  '/courses/:courseId/questions/:questionId',
  authLaw,
  validateRequest(createQuestionSchema),
  updateMultipleChoiceQuestion
);

router.post('/courses/:courseId/questions/check-existence', authLaw, checkQuestionsExistence);

router.get('/courses/:courseId/questions/:questionId/usage', authLaw, checkUsage);
router.delete('/courses/:courseId/questions/:questionId', authLaw, deleteQuestion);

export default router;
