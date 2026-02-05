// Routes quản lý chủ đề (topics) - kế thừa courseId từ parent route
import { Router } from 'express';
import validateRequest from '../middlewares/validateRequest.js';
import { createTopicSchema, updateTopicSchema } from '../validators/courseContentValidator.js';
import {
    listTopics,
    getTopic,
    createTopic,
    updateTopic,
    deleteTopic,
    checkDuplicateController,
} from '../controllers/topicController.js';

const router = Router({ mergeParams: true });

router.get('/', listTopics);
router.get('/check-duplicate', checkDuplicateController);
router.get('/:topicId', getTopic);
router.post('/', validateRequest(createTopicSchema), createTopic);
router.put('/:topicId', validateRequest(updateTopicSchema), updateTopic);
router.delete('/:topicId', deleteTopic);

export default router;
