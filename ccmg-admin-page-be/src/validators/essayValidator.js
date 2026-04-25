// Validator cho câu hỏi tự luận
import Joi from 'joi';
import { capitalizeFirstCharacter, normalizeQuestionContent } from '../utils/textSanitizer.js';

const annotationSchema = Joi.object({
  // Cho phép chú thích dài theo đúng cụm văn bản được chọn, chỉ ràng buộc không rỗng sau khi trim.
  term: Joi.string().trim().min(1).required().messages({
    'string.empty': 'Thuật ngữ chú thích không được để trống.',
    'any.required': 'Thuật ngữ chú thích là bắt buộc.',
  }),
  dictionaryId: Joi.string().trim().allow('').optional(),
  startIndex: Joi.number().integer().min(0).optional(),
  endIndex: Joi.number().integer().greater(Joi.ref('startIndex')).optional(),
  field: Joi.string().trim().valid('content', 'option', 'explanation').optional().default('content'),
  optionIndex: Joi.number().integer().min(0).allow(null).optional(),
});

// Schema tạo câu hỏi tự luận
export const createEssaySchema = Joi.object({
  id: Joi.string().trim().allow('', null),
  content: Joi.string().required().custom((value, helpers) => {
    // Chuẩn hóa dữ liệu trước khi kiểm tra độ dài và lưu xuống DB.
    const normalized = capitalizeFirstCharacter(normalizeQuestionContent(value));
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
  annotations: Joi.array().items(annotationSchema).max(100).optional().default([]),
});

// Schema query tìm kiếm câu hỏi tự luận
export const queryEssaySchema = Joi.object({
  category: Joi.string().trim().allow('', null),
}).unknown(false);

export default {
  createEssaySchema,
  queryEssaySchema,
};
