// Routes quản lý câu hỏi trắc nghiệm
import { Router } from 'express';
import {
  createMultipleChoiceQuestion,
  deleteQuestion,
  listQuestions,
} from '../controllers/questionController.js';
import validateRequest from '../middlewares/validateRequest.js';
import { createQuestionSchema } from '../validators/questionValidator.js';

const router = Router();

router.get('/courses/:courseId/questions', listQuestions);

router.post(
  '/courses/:courseId/questions',
  validateRequest(createQuestionSchema),
  createMultipleChoiceQuestion
);

router.delete('/courses/:courseId/questions/:questionId', deleteQuestion);

export default router;
