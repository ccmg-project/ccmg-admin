import express from 'express';
import authorize from '../middlewares/authorize.js';
import validateRequest from '../middlewares/validateRequest.js';
import {
  listDictionariesController,
  getDictionaryController,
  createDictionaryController,
  updateDictionaryController,
  deleteDictionaryController,
  checkDuplicateDictionaryController,
} from '../controllers/dictionaryController.js';
import {
  createDictionarySchema,
  updateDictionarySchema,
} from '../validators/dictionaryValidator.js';

const router = express.Router();

router.use(authorize(['admin', 'law']));

router.get('/dictionaries/check-duplicate', checkDuplicateDictionaryController);
router.get('/dictionaries', listDictionariesController);
router.get('/dictionaries/:id', getDictionaryController);
router.post('/dictionaries', validateRequest(createDictionarySchema), createDictionaryController);
router.put('/dictionaries/:id', validateRequest(updateDictionarySchema), updateDictionaryController);
router.delete('/dictionaries/:id', deleteDictionaryController);

export default router;
