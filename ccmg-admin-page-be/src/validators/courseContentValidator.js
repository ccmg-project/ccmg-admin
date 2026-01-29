// Validator cho nội dung khóa học (chủ đề và bài học)
import Joi from 'joi';

// Schema tạo chủ đề mới
export const createTopicSchema = Joi.object({
    topicName: Joi.string().required().messages({
        'string.empty': 'Tên chủ đề không được để trống.',
        'any.required': 'Tên chủ đề là bắt buộc.',
    }),
    description: Joi.string().required().messages({
        'string.empty': 'Mô tả không được để trống.',
        'any.required': 'Mô tả là bắt buộc.',
    }),
});

// Schema cập nhật chủ đề
export const updateTopicSchema = Joi.object({
    topicName: Joi.string().required().messages({
        'string.empty': 'Tên chủ đề không được để trống.',
        'any.required': 'Tên chủ đề là bắt buộc.',
    }),
    description: Joi.string().required().messages({
        'string.empty': 'Mô tả không được để trống.',
        'any.required': 'Mô tả là bắt buộc.',
    }),
});

// Schema tạo bài học mới
export const createLessonSchema = Joi.object({
    lessonName: Joi.string().required().messages({
        'string.empty': 'Tên bài học không được để trống.',
        'any.required': 'Tên bài học là bắt buộc.',
    }),
    description: Joi.string().required().messages({
        'string.empty': 'Mô tả không được để trống.',
        'any.required': 'Mô tả là bắt buộc.',
    }),
    content: Joi.string().required().messages({
        'string.empty': 'Nội dung không được để trống.',
        'any.required': 'Nội dung là bắt buộc.',
    }),
    imageUrl: Joi.string().uri().required().messages({
        'string.empty': 'URL hình ảnh không được để trống.',
        'string.uri': 'Đường dẫn ảnh không hợp lệ.',
        'any.required': 'URL hình ảnh là bắt buộc.',
    }),
    order: Joi.number().integer().min(0).optional(),
});

// Schema cập nhật bài học
export const updateLessonSchema = Joi.object({
    lessonName: Joi.string().required().messages({
        'string.empty': 'Tên bài học không được để trống.',
        'any.required': 'Tên bài học là bắt buộc.',
    }),
    description: Joi.string().required().messages({
        'string.empty': 'Mô tả không được để trống.',
        'any.required': 'Mô tả là bắt buộc.',
    }),
    content: Joi.string().required().messages({
        'string.empty': 'Nội dung không được để trống.',
        'any.required': 'Nội dung là bắt buộc.',
    }),
    imageUrl: Joi.string().uri().required().messages({
        'string.empty': 'URL hình ảnh không được để trống.',
        'string.uri': 'Đường dẫn ảnh không hợp lệ.',
        'any.required': 'URL hình ảnh là bắt buộc.',
    }),
    order: Joi.number().integer().min(0).optional(),
});
