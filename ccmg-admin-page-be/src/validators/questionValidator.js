// Validator cho câu hỏi trắc nghiệm
import Joi from 'joi';
import { normalizeOptionText, normalizeQuestionContent } from '../utils/textSanitizer.js';

// Schema cho mỗi đáp án
const answerSchema = Joi.object({
  label: Joi.string()
    .trim()
    .pattern(/^[A-Z]$/)
    .optional(),
  text: Joi.string().trim().min(1).required().messages({
    'string.empty': 'Nội dung đáp án không được để trống.',
    'string.min': 'Nội dung đáp án phải có ít nhất 1 ký tự.',
    'any.required': 'Vui lòng nhập nội dung cho đáp án.',
  }),
  isCorrect: Joi.boolean().optional(),
});

// Schema cơ bản cho câu hỏi
const baseSchema = Joi.object({
  id: Joi.string().trim().allow('', null),
  content: Joi.string().required().custom((value, helpers) => {
    const normalized = normalizeQuestionContent(value);
    if (normalized.length < 5) {
      return helpers.error('string.min');
    }
    return normalized;
  }).messages({
    'string.empty': 'Nội dung câu hỏi không được để trống.',
    'string.min': 'Nội dung câu hỏi quá ngắn (tối thiểu 5 ký tự).',
    'any.required': 'Vui lòng nhập nội dung câu hỏi.',
  }),
  options: Joi.array().items(answerSchema).min(2).max(10).required().messages({
    'array.min': 'Câu hỏi trắc nghiệm phải có ít nhất 2 lựa chọn.',
    'array.max': 'Câu hỏi trắc nghiệm không được quá 10 lựa chọn.',
    'any.required': 'Danh sách lựa chọn là bắt buộc.',
  }),
  topicNumber: Joi.number().integer().min(1).max(14).allow(null).empty('').optional().messages({
    'number.base': 'Chuyên đề phải là số từ 1 đến 14 nếu có nhập.',
    'number.min': 'Chuyên đề phải từ 1 đến 14.',
    'number.max': 'Chuyên đề phải từ 1 đến 14.',
  }),
  isLawUpdating: Joi.boolean().optional().default(false),
  isPriority: Joi.boolean().optional().default(false),
  explanation: Joi.string().trim().allow('').default(''),
  youtubeUrl: Joi.string().trim().uri().allow('').default('').messages({
    'string.uri': 'Đường dẫn Youtube không hợp lệ.',
  }),
});

// Chuyển index thành chữ cái (0 -> A, 1 -> B, ...)
const letterFromIndex = (index) => String.fromCharCode(65 + index);

// Chuẩn hóa dữ liệu câu hỏi
const normalizeQuestionPayload = (value, helpers) => {
  // Chuẩn hóa các đáp án
  const options = (value.options || value.answers || []).map((answer, index) => ({
    key: answer.label?.toUpperCase() || answer.key?.toUpperCase() || letterFromIndex(index),
    text: normalizeOptionText(
      answer.text,
      answer.label?.toUpperCase() || answer.key?.toUpperCase() || letterFromIndex(index)
    ),
    isCorrect: Boolean(answer.isCorrect),
  }));

  if (options.some((answer) => !answer.text)) {
    return helpers.error('any.invalid', {
      message: 'Nội dung đáp án không hợp lệ sau chuẩn hóa. Vui lòng kiểm tra lại.',
    });
  }

  // Kiểm tra label trùng
  const duplicateLabels = options.reduce((acc, answer) => {
    acc[answer.key] = (acc[answer.key] || 0) + 1;
    return acc;
  }, {});

  const hasDuplicate = Object.values(duplicateLabels).some((count) => count > 1);
  if (hasDuplicate) {
    return helpers.error('any.invalid', {
      message: 'Mỗi tùy chọn phải có nhãn (label) duy nhất.',
    });
  }

  // Xác định đáp án đúng
  const correctOptions = options.filter((answer) => answer.isCorrect);

  if (correctOptions.length !== 1) {
    return helpers.error('any.invalid', {
      message: 'Cần xác định chính xác một đáp án đúng (đánh dấu isCorrect = true ở một tùy chọn).',
    });
  }

  return {
    id: value.id,
    content: normalizeQuestionContent(value.content),
    options: options,
    topicNumber: value.topicNumber,
    isLawUpdating: Boolean(value.isLawUpdating),
    isPriority: Boolean(value.isPriority),
    explanation: value.explanation?.trim() || '',
    youtubeUrl: value.youtubeUrl?.trim() || '',
  };
};

export const createQuestionSchema = baseSchema.custom(normalizeQuestionPayload, 'Chuẩn hóa dữ liệu câu hỏi');

export default {
  createQuestionSchema,
};
