// Validator dùng chung cho banner và video ads.
import Joi from 'joi';

const statusInputSchema = Joi.string().trim().lowercase().valid('active', 'inactive').messages({
    'any.only': 'Trạng thái chỉ chấp nhận active hoặc inactive.',
});

const orderInputSchema = Joi.number().integer().min(0).messages({
    'number.base': 'Thứ tự hiển thị phải là số nguyên.',
    'number.integer': 'Thứ tự hiển thị phải là số nguyên.',
    'number.min': 'Thứ tự hiển thị phải lớn hơn hoặc bằng 0.',
});

const positionInputSchema = Joi.string().trim().uppercase().valid('HOME', 'COURSE_HUB', 'EXAM_HUB', 'POPUP').messages({
    'any.only': 'Vị trí chỉ chấp nhận HOME, COURSE_HUB, EXAM_HUB hoặc POPUP.',
});

const baseAdSchema = {
    title: Joi.string().trim().min(1).max(200).messages({
        'string.empty': 'Tiêu đề không được để trống.',
        'string.min': 'Tiêu đề không được để trống.',
        'string.max': 'Tiêu đề không được vượt quá {#limit} ký tự.',
    }),
    description: Joi.string().trim().min(1).max(5000).messages({
        'string.empty': 'Mô tả không được để trống.',
        'string.min': 'Mô tả không được để trống.',
        'string.max': 'Mô tả không được vượt quá {#limit} ký tự.',
    }),
    linkUrl: Joi.string().trim().uri().messages({
        'string.empty': 'Đường dẫn không được để trống.',
        'string.uri': 'Đường dẫn phải là URL hợp lệ.',
    }),
    startDate: Joi.date().messages({
        'date.base': 'Ngày bắt đầu không hợp lệ.',
    }),
    endDate: Joi.alternatives()
        .try(Joi.date(), Joi.valid(null, ''))
        .messages({
            'alternatives.match': 'Ngày kết thúc không hợp lệ.',
        }),
    status: statusInputSchema,
    order: orderInputSchema,
    position: positionInputSchema,
};

const buildAdSchema = ({ mediaField, requiredForCreate = false }) => {
    const schema = Joi.object({
        ...baseAdSchema,
        [mediaField]: Joi.string().trim().uri().allow('').messages({
            'string.uri': `${mediaField} phải là URL hợp lệ.`,
        }),
    }).custom((value, helpers) => {
        const hasStartDate = value.startDate !== undefined && value.startDate !== null && value.startDate !== '';
        const hasEndDate = value.endDate !== undefined && value.endDate !== null && value.endDate !== '';
        if (hasStartDate && hasEndDate) {
            const startDate = new Date(value.startDate);
            const endDate = new Date(value.endDate);
            if (endDate.getTime() <= startDate.getTime()) {
                return helpers.error('any.invalid', { message: 'Ngày kết thúc phải sau ngày bắt đầu.' });
            }
        }
        return value;
    }, 'Kiểm tra tính hợp lệ của khoảng thời gian');

    if (requiredForCreate) {
        return schema.keys({
            title: baseAdSchema.title.required().messages({
                'any.required': 'Tiêu đề là bắt buộc.',
            }),
            description: baseAdSchema.description.required().messages({
                'any.required': 'Mô tả là bắt buộc.',
            }),
            linkUrl: baseAdSchema.linkUrl.required().messages({
                'any.required': 'Đường dẫn là bắt buộc.',
            }),
            startDate: baseAdSchema.startDate.required().messages({
                'any.required': 'Ngày bắt đầu là bắt buộc.',
            }),
        });
    }

    return schema.min(1).messages({
        'object.min': 'Vui lòng nhập ít nhất một trường cần cập nhật.',
    });
};

export const createBannerSchema = buildAdSchema({
    mediaField: 'imageUrl',
    requiredForCreate: true,
});

export const updateBannerSchema = buildAdSchema({
    mediaField: 'imageUrl',
});

export const createVideoAdSchema = buildAdSchema({
    mediaField: 'videoUrl',
    requiredForCreate: true,
});

export const updateVideoAdSchema = buildAdSchema({
    mediaField: 'videoUrl',
});

export default {
    createBannerSchema,
    updateBannerSchema,
    createVideoAdSchema,
    updateVideoAdSchema,
};
