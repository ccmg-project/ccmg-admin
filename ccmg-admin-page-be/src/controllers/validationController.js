// Controller kiểm tra trùng lặp nội dung câu hỏi
import httpStatus from 'http-status';
import Joi from 'joi';
import essayService from '../services/essayService.js';
import questionService from '../services/questionService.js';
import { normalizeQuestionContent } from '../utils/textSanitizer.js';

// Xác định courseId từ group
const getCourseId = (group) => {
    if (group === 'co-so' || group === 'Kiến thức cơ sở') return 'co-so';
    if (group === 'chuyen-mon' || group === 'Kiến thức chuyên môn') return 'chuyen-mon';
    return group;
};

// Schema validate request kiểm tra trùng
const duplicateCheckSchema = Joi.object({
    type: Joi.string().valid('multiple-choice', 'essay').required(),
    group: Joi.string().allow('').optional(),
    content: Joi.string().trim().required(),
    excludeId: Joi.string().trim().allow(null, '').optional(),
});

// Kiểm tra nội dung câu hỏi có trùng không
export const checkDuplicate = async (req, res, next) => {
    try {
        const value = await duplicateCheckSchema.validateAsync(req.body);
        const { type, group, excludeId } = value;
        const content = normalizeQuestionContent(value.content);

        let exists = false;

        if (type === 'essay') {
            exists = await essayService.checkContentExists(content, excludeId);
        } else {
            const courseId = getCourseId(group);
            exists = await questionService.checkContentExists(courseId, content, excludeId);
        }

        if (exists) {
            return res.status(httpStatus.OK).json({
                exists: true,
                message: 'Câu hỏi này đã tồn tại trong hệ thống.',
            });
        }

        res.status(httpStatus.OK).json({
            exists: false,
            message: 'Nội dung hợp lệ.',
        });
    } catch (error) {
        next(error);
    }
};

export default { checkDuplicate };
