// Validator cho tin tức & thông báo
import Joi from 'joi';

// Schema tạo thông báo mới
export const createAnnouncementSchema = Joi.object({
    title: Joi.string().trim().min(1).max(200).required().messages({
        'string.min': 'Tiêu đề không được để trống.',
        'string.max': 'Tiêu đề không được vượt quá {#limit} ký tự.',
    }),
    content: Joi.string().trim().min(1).max(5000).required().messages({
        'string.min': 'Nội dung không được để trống.',
        'string.max': 'Nội dung không được vượt quá {#limit} ký tự.',
    }),
    priority: Joi.number().integer().min(0).default(0),
    expiresAt: Joi.date().iso().allow(null, ''),
}).messages({
    'any.required': '{{#label}} là bắt buộc.',
    'string.empty': '{{#label}} không được để trống.',
});

// Schema cập nhật thông báo
export const updateAnnouncementSchema = Joi.object({
    title: Joi.string().trim().min(1).max(200).messages({
        'string.min': 'Tiêu đề không được để trống.',
        'string.max': 'Tiêu đề không được vượt quá {#limit} ký tự.',
    }),
    content: Joi.string().trim().min(1).max(5000).messages({
        'string.min': 'Nội dung không được để trống.',
        'string.max': 'Nội dung không được vượt quá {#limit} ký tự.',
    }),
    priority: Joi.number().integer().min(0),
    expiresAt: Joi.date().iso().allow(null, ''),
}).messages({
    'string.empty': '{{#label}} không được để trống.',
});

export default {
    createAnnouncementSchema,
    updateAnnouncementSchema,
};
