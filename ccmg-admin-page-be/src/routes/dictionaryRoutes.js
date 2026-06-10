import express from 'express';
import authorize from '../middlewares/authorize.js';
import validateRequest from '../middlewares/validateRequest.js';
import uploadExcel from '../middlewares/uploadExcelMiddleware.js';
import {
  listDictionariesController,
  getDictionaryController,
  createDictionaryController,
  updateDictionaryController,
  deleteDictionaryController,
  bulkAutoAnnotateDictionariesController,
  getBulkAutoAnnotateDictionaryJobStatusController,
  checkDuplicateDictionaryController,
  downloadDictionaryImportTemplateController,
  importDictionariesFromSpreadsheetController,
  confirmImportDictionariesFromSpreadsheetController,
  getImportDictionariesConfirmJobStatusController,
} from '../controllers/dictionaryController.js';
import {
  createDictionarySchema,
  updateDictionarySchema,
  bulkDictionaryAutoAnnotateSchema,
} from '../validators/dictionaryValidator.js';

const router = express.Router();

router.use(authorize(['admin', 'law']));

router.get('/dictionaries/import/template', downloadDictionaryImportTemplateController);
router.post('/dictionaries/import', uploadExcel.single('file'), importDictionariesFromSpreadsheetController);
router.post('/dictionaries/import/confirm', confirmImportDictionariesFromSpreadsheetController);
router.get('/dictionaries/import/confirm/jobs/:jobId', getImportDictionariesConfirmJobStatusController);
router.get('/dictionaries/check-duplicate', checkDuplicateDictionaryController);
router.post(
  '/dictionaries/auto-annotate/bulk',
  validateRequest(bulkDictionaryAutoAnnotateSchema),
  bulkAutoAnnotateDictionariesController
);
router.get(
  '/dictionaries/auto-annotate/bulk/jobs/:jobId',
  getBulkAutoAnnotateDictionaryJobStatusController
);
router.get('/dictionaries', listDictionariesController);
router.get('/dictionaries/:id', getDictionaryController);
router.post('/dictionaries', validateRequest(createDictionarySchema), createDictionaryController);
router.put('/dictionaries/:id', validateRequest(updateDictionarySchema), updateDictionaryController);
router.delete('/dictionaries/:id', deleteDictionaryController);

export default router;
