import express from 'express';
import authorize from '../middlewares/authorize.js';
import validateRequest from '../middlewares/validateRequest.js';
import {
  createTtsAbbreviationController,
  deleteTtsAbbreviationController,
  getTtsAbbreviationByIdController,
  listTtsAbbreviationsController,
  updateTtsAbbreviationController,
} from '../controllers/ttsAbbreviationController.js';
import {
  createTtsAbbreviationSchema,
  updateTtsAbbreviationSchema,
} from '../validators/ttsAbbreviationValidator.js';

const router = express.Router();

router.use(authorize(['admin', 'law']));

router.get('/tts-abbreviations', listTtsAbbreviationsController);
router.get('/tts-abbreviations/:id', getTtsAbbreviationByIdController);
router.post('/tts-abbreviations', validateRequest(createTtsAbbreviationSchema), createTtsAbbreviationController);
router.put('/tts-abbreviations/:id', validateRequest(updateTtsAbbreviationSchema), updateTtsAbbreviationController);
router.delete('/tts-abbreviations/:id', deleteTtsAbbreviationController);

export default router;
