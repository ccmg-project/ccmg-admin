import Joi from 'joi';

// Schema tạo mới từ điển
export const createDictionarySchema = Joi.object({
  term: Joi.string().trim().min(1).max(255).required().messages({
    'string.empty': 'Thuật ngữ không được để trống.',
    'string.max': 'Thuật ngữ không được vượt quá {#limit} ký tự.',
    'any.required': 'Thuật ngữ là bắt buộc.',
  }),
  definition: Joi.string().trim().min(1).required().messages({
    'string.empty': 'Định nghĩa không được để trống.',
    'any.required': 'Định nghĩa là bắt buộc.',
  }),
  autoAnnotateEnabled: Joi.boolean(),
});

// Schema cập nhật từ điển
export const updateDictionarySchema = Joi.object({
  term: Joi.string().trim().min(1).max(255).messages({
    'string.empty': 'Thuật ngữ không được để trống.',
    'string.max': 'Thuật ngữ không được vượt quá {#limit} ký tự.',
  }),
  definition: Joi.string().trim().min(1).messages({
    'string.empty': 'Định nghĩa không được để trống.',
  }),
  autoAnnotateEnabled: Joi.boolean(),
})
  .min(1)
  .messages({
    'object.min': 'Cần ít nhất 1 trường để cập nhật.',
  });

export default {
  createDictionarySchema,
  updateDictionarySchema,
};
