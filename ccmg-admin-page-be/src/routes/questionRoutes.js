// Routes quản lý câu hỏi trắc nghiệm
import { Router } from 'express';
import {
  createMultipleChoiceQuestion,
  updateMultipleChoiceQuestion,
  bulkUpdateMultipleChoiceTopicNumber,
  bulkUpdateMultipleChoiceStatus,
  bulkDeleteMultipleChoiceQuestions,
  deleteQuestion,
  listQuestions,
  getQuestionById,
  checkQuestionsExistence,
  checkUsage,
  checkExamHistoryUsage,
  syncQuestionExamHistories,
  createQuestionVoiceTtsJob,
  commitQuestionVoiceTtsJob,
  uploadQuestionVoiceFile,
  getQuestionVoiceTtsJobStatus,
  downloadMultipleChoiceImportTemplate,
  downloadMultipleChoiceExportWorkbook,
  importMultipleChoiceQuestions,
  confirmImportMultipleChoiceQuestions,
  getImportMultipleChoiceConfirmJobStatus,
  getBulkQuestionActionJobStatus,
} from '../controllers/questionController.js';
import validateRequest from '../middlewares/validateRequest.js';
import authorize from '../middlewares/authorize.js';
import uploadExcel from '../middlewares/uploadExcelMiddleware.js';
import uploadAudio from '../middlewares/uploadAudioMiddleware.js';
import {
  createQuestionSchema,
  bulkUpdateQuestionTopicSchema,
  bulkUpdateQuestionStatusSchema,
  bulkDeleteQuestionSchema,
  syncQuestionExamHistorySchema,
  createQuestionVoiceTtsJobSchema,
  commitQuestionVoiceTtsJobSchema,
  uploadQuestionVoiceFileSchema,
} from '../validators/questionValidator.js';

const router = Router();

const authLaw = authorize(['admin', 'law']);
const authAdmin = authorize(['admin']);

router.get('/questions/import/template', authLaw, downloadMultipleChoiceImportTemplate);
// Chỉ admin được phép export toàn bộ ngân hàng câu hỏi.
router.get('/questions/export', authAdmin, downloadMultipleChoiceExportWorkbook);
router.post(
  '/questions/voice/tts/jobs',
  authLaw,
  validateRequest(createQuestionVoiceTtsJobSchema),
  createQuestionVoiceTtsJob
);
router.post(
  '/questions/voice/tts/jobs/:jobId/commit',
  authLaw,
  validateRequest(commitQuestionVoiceTtsJobSchema),
  commitQuestionVoiceTtsJob
);
router.post(
  '/questions/voice/upload',
  authLaw,
  uploadAudio.single('file'),
  validateRequest(uploadQuestionVoiceFileSchema),
  uploadQuestionVoiceFile
);
router.get('/questions/voice/tts/jobs/:jobId', authLaw, getQuestionVoiceTtsJobStatus);
router.post(
  '/questions/topic-number/bulk-update',
  authLaw,
  validateRequest(bulkUpdateQuestionTopicSchema),
  bulkUpdateMultipleChoiceTopicNumber
);
router.post(
  '/questions/status/bulk-update',
  authLaw,
  validateRequest(bulkUpdateQuestionStatusSchema),
  bulkUpdateMultipleChoiceStatus
);
router.post(
  '/questions/bulk-delete',
  authLaw,
  validateRequest(bulkDeleteQuestionSchema),
  bulkDeleteMultipleChoiceQuestions
);
router.get('/questions/bulk-actions/jobs/:jobId', authLaw, getBulkQuestionActionJobStatus);

router.get('/categories/:category/questions', authLaw, listQuestions);
router.get('/categories/:category/questions/:questionId', authLaw, getQuestionById);

router.post(
  '/categories/:category/questions',
  authLaw,
  validateRequest(createQuestionSchema),
  createMultipleChoiceQuestion
);

router.put(
  '/categories/:category/questions/:questionId',
  authLaw,
  validateRequest(createQuestionSchema),
  updateMultipleChoiceQuestion
);

router.post('/categories/:category/questions/check-existence', authLaw, checkQuestionsExistence);

router.post(
  '/categories/:category/questions/import',
  authLaw,
  uploadExcel.single('file'),
  importMultipleChoiceQuestions
);
router.post('/categories/:category/questions/import/confirm', authLaw, confirmImportMultipleChoiceQuestions);
router.get(
  '/categories/:category/questions/import/confirm/jobs/:jobId',
  authLaw,
  getImportMultipleChoiceConfirmJobStatus
);

router.get('/categories/:category/questions/:questionId/usage', authLaw, checkUsage);
router.get('/categories/:category/questions/:questionId/exam-histories/usage', authLaw, checkExamHistoryUsage);
router.post(
  '/categories/:category/questions/:questionId/exam-histories/sync',
  authLaw,
  validateRequest(syncQuestionExamHistorySchema),
  syncQuestionExamHistories
);
router.delete('/categories/:category/questions/:questionId', authLaw, deleteQuestion);

export default router;
