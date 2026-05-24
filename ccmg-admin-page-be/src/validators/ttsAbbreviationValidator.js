import Joi from 'joi';
import { normalizeQuestionContent } from '../utils/textSanitizer.js';

const normalizeBoolean = (value) => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['1', 'true', 'yes', 'y', 'on'].includes(normalized)) return true;
    if (['0', 'false', 'no', 'n', 'off'].includes(normalized)) return false;
  }
  return value;
};

const normalizeAbbreviationText = (value, helpers) => {
  const normalized = normalizeQuestionContent(value);
  if (!normalized) {
    return helpers.error('string.empty');
  }
  return normalized;
};

const normalizeExpansionText = (value, helpers) => {
  const normalized = normalizeQuestionContent(value);
  if (!normalized) {
    return helpers.error('string.empty');
  }
  return normalized;
};

const createPayloadSchema = Joi.object({
  abbreviation: Joi.string().trim().min(1).max(120).required().custom(normalizeAbbreviationText).messages({
    'string.empty': 'Từ viết tắt không được để trống.',
    'string.min': 'Từ viết tắt không được để trống.',
    'string.max': 'Từ viết tắt vượt quá độ dài cho phép.',
    'any.required': 'Từ viết tắt là bắt buộc.',
  }),
  expansion: Joi.string().trim().min(1).max(1000).required().custom(normalizeExpansionText).messages({
    'string.empty': 'Nội dung mở rộng không được để trống.',
    'string.min': 'Nội dung mở rộng không được để trống.',
    'string.max': 'Nội dung mở rộng vượt quá độ dài cho phép.',
    'any.required': 'Nội dung mở rộng là bắt buộc.',
  }),
  isActive: Joi.boolean().optional().default(true).messages({
    'boolean.base': 'Trạng thái kích hoạt phải là true/false.',
  }),
  priority: Joi.number().integer().min(-1000).max(1000).optional().default(0).messages({
    'number.base': 'Ưu tiên phải là số nguyên.',
    'number.integer': 'Ưu tiên phải là số nguyên.',
    'number.min': 'Ưu tiên nhỏ nhất là -1000.',
    'number.max': 'Ưu tiên lớn nhất là 1000.',
  }),
});

const updatePayloadSchema = Joi.object({
  abbreviation: Joi.string().trim().min(1).max(120).custom(normalizeAbbreviationText).messages({
    'string.empty': 'Từ viết tắt không được để trống.',
    'string.min': 'Từ viết tắt không được để trống.',
    'string.max': 'Từ viết tắt vượt quá độ dài cho phép.',
  }),
  expansion: Joi.string().trim().min(1).max(1000).custom(normalizeExpansionText).messages({
    'string.empty': 'Nội dung mở rộng không được để trống.',
    'string.min': 'Nội dung mở rộng không được để trống.',
    'string.max': 'Nội dung mở rộng vượt quá độ dài cho phép.',
  }),
  isActive: Joi.boolean().messages({
    'boolean.base': 'Trạng thái kích hoạt phải là true/false.',
  }),
  priority: Joi.number().integer().min(-1000).max(1000).messages({
    'number.base': 'Ưu tiên phải là số nguyên.',
    'number.integer': 'Ưu tiên phải là số nguyên.',
    'number.min': 'Ưu tiên nhỏ nhất là -1000.',
    'number.max': 'Ưu tiên lớn nhất là 1000.',
  }),
})
  .min(1)
  .messages({
    'object.min': 'Cần ít nhất một trường để cập nhật.',
  });

export const listTtsAbbreviationsSchema = Joi.object({
  includeInactive: Joi.alternatives().try(Joi.boolean(), Joi.string(), Joi.number()).optional(),
}).custom((value) => ({
  ...value,
  includeInactive: normalizeBoolean(value.includeInactive),
}));

export const createTtsAbbreviationSchema = createPayloadSchema;
export const updateTtsAbbreviationSchema = updatePayloadSchema;

export default {
  listTtsAbbreviationsSchema,
  createTtsAbbreviationSchema,
  updateTtsAbbreviationSchema,
};

