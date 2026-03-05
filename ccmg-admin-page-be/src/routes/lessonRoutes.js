// Routes quản lý bài học (lessons) - kế thừa courseId và topicId từ parent route
import { Router } from 'express';
import validateRequest from '../middlewares/validateRequest.js';
import authorize from '../middlewares/authorize.js';
import { createLessonSchema, updateLessonSchema } from '../validators/courseContentValidator.js';
import {
    listLessons,
    getLesson,
    createLesson,
    updateLesson,
    deleteLesson,
} from '../controllers/lessonController.js';

const router = Router({ mergeParams: true });

// Route Lessons cho phép admin và law truy cập
router.use(authorize(['admin', 'law']));

router.get('/', listLessons);
router.get('/:lessonId', getLesson);
router.post('/', validateRequest(createLessonSchema), createLesson);
router.put('/:lessonId', validateRequest(updateLessonSchema), updateLesson);
router.delete('/:lessonId', deleteLesson);

export default router;
