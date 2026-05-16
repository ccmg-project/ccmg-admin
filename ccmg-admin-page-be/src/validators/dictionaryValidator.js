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

// Schema bật/tắt tự động chú thích hàng loạt cho danh sách thuật ngữ.
export const bulkDictionaryAutoAnnotateSchema = Joi.object({
  dictionaryIds: Joi.array()
    .items(Joi.string().trim().min(1))
    .min(1)
    .required()
    .messages({
      'array.base': 'Danh sách thuật ngữ cần cập nhật không hợp lệ.',
      'array.min': 'Danh sách thuật ngữ cần cập nhật đang trống.',
      'any.required': 'Thiếu danh sách thuật ngữ cần cập nhật.',
    }),
  enabled: Joi.boolean().optional().default(true),
  // Mặc định chạy nền để tránh timeout khi quét/cập nhật số lượng câu hỏi lớn.
  async: Joi.boolean().optional().default(true),
});

export default {
  createDictionarySchema,
  updateDictionarySchema,
  bulkDictionaryAutoAnnotateSchema,
};
