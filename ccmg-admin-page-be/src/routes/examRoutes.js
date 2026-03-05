// Routes quản lý bộ đề thi (trắc nghiệm và tự luận)
import { Router } from 'express';
import {
  createCourseExam,
  createEssayExamController,
  listCourseExams,
  listEssayExamController,
  updateCourseExam,
  deleteCourseExam,
  updateEssayExamController,
  deleteEssayExamController,
  checkDuplicateController,
} from '../controllers/examController.js';
import validateRequest from '../middlewares/validateRequest.js';
import authorize from '../middlewares/authorize.js';
import { createCourseExamSchema, createEssayExamSchema } from '../validators/examValidator.js';

const router = Router();

const authLaw = authorize(['admin', 'law']);

// Check trùng tên realtime
router.get('/check-duplicate', authLaw, checkDuplicateController);

// Đề thi trắc nghiệm - theo courseId
router.get('/courses/:courseId/exams', authLaw, listCourseExams);
router.post('/courses/:courseId/exams', authLaw, validateRequest(createCourseExamSchema), createCourseExam);
router.put('/courses/:courseId/exams/:examId', authLaw, validateRequest(createCourseExamSchema), updateCourseExam);
router.delete('/courses/:courseId/exams/:examId', authLaw, deleteCourseExam);

// Đề thi tự luận - theo category
router.get('/essay-exams', authLaw, listEssayExamController);
router.post('/essay-exams', authLaw, validateRequest(createEssayExamSchema), createEssayExamController);
router.put('/essay-exams/:category/:examId', authLaw, validateRequest(createEssayExamSchema), updateEssayExamController);
router.delete('/essay-exams/:category/:examId', authLaw, deleteEssayExamController);

export default router;
