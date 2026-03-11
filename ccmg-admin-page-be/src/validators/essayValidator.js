// Validator cho câu hỏi tự luận
import Joi from 'joi';

// Schema tạo câu hỏi tự luận
export const createEssaySchema = Joi.object({
  id: Joi.string().trim().allow('', null),
  content: Joi.string().trim().min(10).required().messages({
    'string.min': 'Nội dung câu hỏi tự luận phải có ít nhất 10 ký tự.',
  }),
  tag: Joi.string().trim().allow('', null),
  category: Joi.string().trim().valid('CO_SO', 'CHUYEN_MON').required(),
  keywords: Joi.array()
    .items(Joi.string().trim().min(1))
    .min(1)
    .required()
    .messages({
      'array.min': 'Cần ít nhất một từ khóa cho câu hỏi tự luận.',
    }),
  isLawUpdating: Joi.boolean().optional().default(false),
  isVerified: Joi.boolean().default(false),
});

// Schema query tìm kiếm câu hỏi tự luận
export const queryEssaySchema = Joi.object({
  tag: Joi.string().trim().allow('', null),
  category: Joi.string().trim().allow('', null),
}).unknown(false);

export default {
  createEssaySchema,
  queryEssaySchema,
};
