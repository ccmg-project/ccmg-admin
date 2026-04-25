// Controller kiểm tra trùng lặp câu hỏi
import httpStatus from 'http-status';
import Joi from 'joi';
import essayService from '../services/essay/essayService.js';
import questionService from '../services/question/questionService.js';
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
    options: Joi.array()
        .items(
            Joi.object({
                text: Joi.string().allow('').optional(),
                isCorrect: Joi.boolean().optional(),
                label: Joi.string().allow('').optional(),
                key: Joi.string().allow('').optional(),
            }).unknown(true)
        )
        .optional()
        .default([]),
});

// Kiểm tra nội dung câu hỏi có trùng không
export const checkDuplicate = async (req, res, next) => {
    try {
        const value = await duplicateCheckSchema.validateAsync(req.body);
        const { type, group, excludeId, options = [] } = value;
        const content = normalizeQuestionContent(value.content);

        if (type === 'essay') {
            const exists = await essayService.checkContentExists(content, excludeId);
            if (exists) {
                return res.status(httpStatus.OK).json({
                    exists: true,
                    action: 'exact',
                    targetId: '',
                    message: 'Câu hỏi này đã tồn tại trong hệ thống.',
                });
            }

            return res.status(httpStatus.OK).json({
                exists: false,
                action: 'create',
                targetId: '',
                message: 'Nội dung hợp lệ.',
            });
        }

        const courseId = getCourseId(group);
        const decision = await questionService.checkDuplicateByContentAndOptions(
            courseId,
            content,
            options,
            excludeId
        );
        const action = decision?.action || 'create';
        const targetId = decision?.targetId || '';
        const exists = Boolean(decision?.exists);

        if (exists) {
            const actionMessage = action === 'exact'
                ? 'trùng hoàn toàn'
                : 'có thể gộp cập nhật';

            return res.status(httpStatus.OK).json({
                exists: true,
                action,
                targetId,
                message: 'Câu hỏi này đã tồn tại trong hệ thống (' + actionMessage + ').',
            });
        }

        return res.status(httpStatus.OK).json({
            exists: false,
            action: 'create',
            targetId: '',
            message: 'Nội dung hợp lệ.',
        });
    } catch (error) {
        next(error);
    }
};

export default { checkDuplicate };

