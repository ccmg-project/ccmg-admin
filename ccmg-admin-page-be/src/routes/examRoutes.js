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
import { createCourseExamSchema, createEssayExamSchema } from '../validators/examValidator.js';

const router = Router();

// Check trùng tên realtime
router.get('/check-duplicate', checkDuplicateController);

// Đề thi trắc nghiệm - theo courseId
router.get('/courses/:courseId/exams', listCourseExams);
router.post('/courses/:courseId/exams', validateRequest(createCourseExamSchema), createCourseExam);
router.put('/courses/:courseId/exams/:examId', validateRequest(createCourseExamSchema), updateCourseExam);
router.delete('/courses/:courseId/exams/:examId', deleteCourseExam);

// Đề thi tự luận - theo category
router.get('/essay-exams', listEssayExamController);
router.post('/essay-exams', validateRequest(createEssayExamSchema), createEssayExamController);
router.put('/essay-exams/:category/:examId', validateRequest(createEssayExamSchema), updateEssayExamController);
router.delete('/essay-exams/:category/:examId', deleteEssayExamController);

export default router;
