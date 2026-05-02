// Validator cho bộ đề thi (trắc nghiệm và tự luận)
import Joi from 'joi';
import { getMultipleChoiceExamCompositionRule } from '../constants/examCompositionRules.js';

const CATEGORY_VALUES = ['CO_SO', 'CHUYEN_MON'];
const MAX_QUESTIONS_PER_EXAM = 50;
const EXAM_STATUS_VALUES = ['active', 'inactive', 'outDate'];

// Loại bỏ câu hỏi trùng lặp
const toUniqueQuestionList = (questions) => {
  const unique = [];
  const seen = new Set();

  questions.forEach((q) => {
    const qId = q?.questionId?.toString().trim();
    if (!qId) {
      return;
    }

    if (!seen.has(qId)) {
      seen.add(qId);
      unique.push({ ...q, questionId: qId });
    }
  });

  return { unique, duplicates: questions.length - unique.length };
};

// Schema cơ bản cho bộ đề
const baseExamSchema = Joi.object({
  name: Joi.string().trim().min(3).max(120).required(),
  time: Joi.alternatives()
    .try(Joi.number().integer().min(1).max(10080), Joi.string().trim())
    .required(),
  category: Joi.string()
    .valid(...CATEGORY_VALUES)
    .required(),
  status: Joi.string()
    .trim()
    .valid(...EXAM_STATUS_VALUES)
    .optional(),
  questions: Joi.array()
    .items(Joi.object({
      order: Joi.number().integer().min(1).required(),
      questionId: Joi.string().trim().required()
    }))
    .min(1)
    .max(MAX_QUESTIONS_PER_EXAM)
    .required(),
})
  .custom((value, helpers) => {
    const { unique, duplicates } = toUniqueQuestionList(value.questions ?? []);

    if (unique.length === 0) {
      return helpers.error('any.invalid', {
        message: 'Danh sách câu hỏi phải có ít nhất 1 phần tử hợp lệ.',
      });
    }

    if (duplicates > 0) {
      return helpers.error('any.invalid', {
        message: 'Danh sách câu hỏi chứa phần tử trùng nhau.',
      });
    }

    const parsedTime = Number.parseInt(value.time, 10);

    if (!Number.isInteger(parsedTime) || parsedTime < 1 || parsedTime > 10080) {
      return helpers.error('any.invalid', {
        message: 'Thời gian làm bài phải là số phút hợp lệ (1 - 10080).',
      });
    }

    return {
      name: value.name.trim(),
      time: parsedTime,
      category: value.category,
      status: value.status,
      questions: unique,
    };
  }, 'Chuẩn hóa dữ liệu bộ đề')
  .messages({
    'any.required': '{{#label}} là bắt buộc.',
    'string.base': '{{#label}} phải là chuỗi.',
    'string.empty': '{{#label}} không được để trống.',
    'string.min': '{{#label}} phải có ít nhất {{#limit}} ký tự.',
    'string.max': '{{#label}} vượt quá {{#limit}} ký tự cho phép.',
    'array.base': '{{#label}} phải là danh sách.',
    'array.min': '{{#label}} cần chứa ít nhất {{#limit}} phần tử.',
    'array.max': '{{#label}} không được vượt quá {{#limit}} phần tử.',
  });

// Schema đề trắc nghiệm - yêu cầu đúng số câu theo lĩnh vực (40 hoặc 30)
export const createCourseExamSchema = baseExamSchema.custom((value, helpers) => {
  const isBasis = value.category === 'CO_SO';
  const compositionRule = getMultipleChoiceExamCompositionRule(value.category);
  const targetCount = Number(compositionRule?.total) || (isBasis ? 40 : 30);
  const currentCount = (value.questions ?? []).length;

  if (currentCount !== targetCount) {
    return helpers.error('any.invalid', {
      message: `Bộ đề trắc nghiệm ${isBasis ? 'Cơ sở' : 'Chuyên môn'} phải chứa đúng ${targetCount} câu hỏi (Hiện tại: ${currentCount}).`,
    });
  }

  return value;
}, 'Yêu cầu đủ số câu hỏi cho bộ đề trắc nghiệm');

// Schema đề tự luận - không giới hạn số câu
export const createEssayExamSchema = baseExamSchema;

// Schema cập nhật nhanh trạng thái cho nhiều bộ đề.
export const bulkUpdateExamStatusSchema = Joi.object({
  examIds: Joi.array()
    .items(
      Joi.string().trim().min(1).required().messages({
        'string.empty': 'ID bộ đề không được để trống.',
        'string.min': 'ID bộ đề không hợp lệ.',
      })
    )
    .min(1)
    .required()
    .messages({
      'array.base': 'Danh sách bộ đề phải là mảng.',
      'array.min': 'Vui lòng chọn ít nhất 1 bộ đề.',
      'any.required': 'Danh sách bộ đề là bắt buộc.',
    }),
  status: Joi.string()
    .trim()
    .valid(...EXAM_STATUS_VALUES)
    .required()
    .messages({
      'any.only': 'Trạng thái bộ đề chỉ nhận một trong các giá trị: active, inactive, outDate.',
      'any.required': 'Vui lòng chọn trạng thái cần cập nhật.',
    }),
  // Cờ async cho phép chuyển xử lý sang job nền để tránh timeout khi danh sách lớn.
  async: Joi.boolean().optional(),
});

export default {
  createCourseExamSchema,
  createEssayExamSchema,
  bulkUpdateExamStatusSchema,
};
