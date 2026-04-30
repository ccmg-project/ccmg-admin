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
  getCourseExamById,
  getEssayExamByIdController,
  randomCourseQuestionsByPriority,
  bulkUpdateExamStatusController,
  getBulkExamActionJobStatusController,
} from '../controllers/examController.js';
import validateRequest from '../middlewares/validateRequest.js';
import authorize from '../middlewares/authorize.js';
import {
  createCourseExamSchema,
  createEssayExamSchema,
  bulkUpdateExamStatusSchema,
} from '../validators/examValidator.js';

const router = Router();

const authLaw = authorize(['admin', 'law']);

// Check trùng tên realtime
router.get('/check-duplicate', authLaw, checkDuplicateController);
router.post('/exams/status/bulk-update', authLaw, validateRequest(bulkUpdateExamStatusSchema), bulkUpdateExamStatusController);
router.get('/exams/bulk-actions/jobs/:jobId', authLaw, getBulkExamActionJobStatusController);

// Đề thi trắc nghiệm - theo category
router.get('/categories/:category/exams', authLaw, listCourseExams);
router.get('/categories/:category/exams/random-questions', authLaw, randomCourseQuestionsByPriority);
router.get('/categories/:category/exams/:examId', authLaw, getCourseExamById);
router.post('/categories/:category/exams', authLaw, validateRequest(createCourseExamSchema), createCourseExam);
router.put('/categories/:category/exams/:examId', authLaw, validateRequest(createCourseExamSchema), updateCourseExam);
router.delete('/categories/:category/exams/:examId', authLaw, deleteCourseExam);

// Đề thi tự luận - theo category
router.get('/essay-exams', authLaw, listEssayExamController);
router.get('/essay-exams/:category/:examId', authLaw, getEssayExamByIdController);
router.post('/essay-exams', authLaw, validateRequest(createEssayExamSchema), createEssayExamController);
router.put('/essay-exams/:category/:examId', authLaw, validateRequest(createEssayExamSchema), updateEssayExamController);
router.delete('/essay-exams/:category/:examId', authLaw, deleteEssayExamController);

export default router;
