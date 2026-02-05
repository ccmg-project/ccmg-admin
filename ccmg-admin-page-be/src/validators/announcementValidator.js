// Validator cho tin tức & thông báo
import Joi from 'joi';

// Schema tạo thông báo mới
export const createAnnouncementSchema = Joi.object({
    title: Joi.string().trim().min(1).max(200).required().messages({
        'string.min': 'Tiêu đề không được để trống.',
        'string.max': 'Tiêu đề không được vượt quá {#limit} ký tự.',
        'any.required': 'Tiêu đề là bắt buộc.',
    }),
    targetUrl: Joi.string().uri().trim().required().messages({
        'string.uri': 'Đường dẫn phải là URL hợp lệ.',
        'any.required': 'Đường dẫn là bắt buộc.',
    }),
    type: Joi.string().valid('news', 'exam', 'system').required().messages({
        'any.only': 'Loại thông báo không hợp lệ.',
        'any.required': 'Loại thông báo là bắt buộc.',
    }),
    isActive: Joi.boolean().default(true),
    startDate: Joi.date().required().messages({
        'any.required': 'Ngày bắt đầu là bắt buộc.',
    }),
    endDate: Joi.date().allow(null, '').optional(),
    priority: Joi.number().integer().min(0).optional(),
}).messages({
    'string.empty': '{{#label}} không được để trống.',
});

// Schema cập nhật thông báo
export const updateAnnouncementSchema = Joi.object({
    title: Joi.string().trim().min(1).max(200).messages({
        'string.min': 'Tiêu đề không được để trống.',
        'string.max': 'Tiêu đề không được vượt quá {#limit} ký tự.',
    }),
    targetUrl: Joi.string().uri().trim().messages({
        'string.uri': 'Đường dẫn phải là URL hợp lệ.',
    }),
    type: Joi.string().valid('news', 'exam', 'system').messages({
        'any.only': 'Loại thông báo không hợp lệ.',
    }),
    isActive: Joi.boolean(),
    startDate: Joi.date(),
    endDate: Joi.date().allow(null, ''),
    priority: Joi.number().integer().min(0),
}).messages({
    'string.empty': '{{#label}} không được để trống.',
});

export default {
    createAnnouncementSchema,
    updateAnnouncementSchema,
};
