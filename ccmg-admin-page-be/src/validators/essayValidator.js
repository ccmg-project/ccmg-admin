// Validator cho câu hỏi tự luận
import Joi from 'joi';
import { normalizeQuestionContent } from '../utils/textSanitizer.js';

// Schema tạo câu hỏi tự luận
export const createEssaySchema = Joi.object({
  id: Joi.string().trim().allow('', null),
  content: Joi.string().required().custom((value, helpers) => {
    const normalized = normalizeQuestionContent(value);
    if (normalized.length < 10) {
      return helpers.error('string.min');
    }
    return normalized;
  }).messages({
    'string.min': 'Nội dung câu hỏi tự luận phải có ít nhất 10 ký tự.',
  }),
  category: Joi.string().trim().valid('CO_SO', 'CHUYEN_MON').required(),
  topicNumber: Joi.number().integer().min(1).max(14).allow(null).empty('').optional().messages({
    'number.base': 'Chuyên đề phải là số từ 1 đến 14 nếu có nhập.',
    'number.min': 'Chuyên đề phải từ 1 đến 14.',
    'number.max': 'Chuyên đề phải từ 1 đến 14.',
  }),
  keywords: Joi.array()
    .items(Joi.string().trim().min(1))
    .min(1)
    .required()
    .messages({
      'array.min': 'Cần ít nhất một từ khóa cho câu hỏi tự luận.',
    }),
  isLawUpdating: Joi.boolean().optional().default(false),
  isPriority: Joi.boolean().optional().default(false),
  isVerified: Joi.boolean().default(false),
});

// Schema query tìm kiếm câu hỏi tự luận
export const queryEssaySchema = Joi.object({
  category: Joi.string().trim().allow('', null),
}).unknown(false);

export default {
  createEssaySchema,
  queryEssaySchema,
};
