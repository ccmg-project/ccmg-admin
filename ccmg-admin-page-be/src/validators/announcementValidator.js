// Validator cho module tin tức và thông báo.
import Joi from 'joi';

const statusInputSchema = Joi.string().trim().lowercase().valid('active', 'inactive').messages({
    'any.only': 'Trạng thái chỉ chấp nhận active hoặc inactive.',
});

const orderInputSchema = Joi.number().integer().min(0).messages({
    'number.base': 'Thứ tự hiển thị phải là số nguyên.',
    'number.integer': 'Thứ tự hiển thị phải là số nguyên.',
    'number.min': 'Thứ tự hiển thị phải lớn hơn hoặc bằng 0.',
});

// Schema tạo thông báo mới.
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
    status: statusInputSchema,
    startDate: Joi.date().required().messages({
        'any.required': 'Ngày bắt đầu là bắt buộc.',
    }),
    endDate: Joi.date().allow(null, '').optional(),
    order: orderInputSchema.optional(),
}).messages({
    'string.empty': '{{#label}} không được để trống.',
});

// Schema cập nhật thông báo.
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
    status: statusInputSchema,
    startDate: Joi.date(),
    endDate: Joi.date().allow(null, ''),
    order: orderInputSchema,
})
    .min(1)
    .messages({
        'string.empty': '{{#label}} không được để trống.',
        'object.min': 'Vui lòng nhập ít nhất một trường cần cập nhật.',
    });

// Schema cập nhật thứ tự hiển thị theo lô.
export const reorderAnnouncementsSchema = Joi.object({
    updates: Joi.array()
        .items(
            Joi.object({
                id: Joi.string().trim().required().messages({
                    'any.required': 'Thiếu id thông báo trong danh sách sắp xếp.',
                }),
                order: orderInputSchema.required(),
            })
        )
        .min(1)
        .required()
        .messages({
            'array.base': 'Danh sách cập nhật thứ tự không hợp lệ.',
            'array.min': 'Danh sách cập nhật thứ tự không được để trống.',
            'any.required': 'Thiếu danh sách cập nhật thứ tự.',
        }),
});

export default {
    createAnnouncementSchema,
    updateAnnouncementSchema,
    reorderAnnouncementsSchema,
};
