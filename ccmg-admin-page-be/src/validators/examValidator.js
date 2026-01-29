// Validator cho bộ đề thi (trắc nghiệm và tự luận)
import Joi from 'joi';

const CATEGORY_VALUES = ['co-so', 'chuyen-mon'];
const MAX_QUESTIONS_PER_EXAM = 50;

// Loại bỏ câu hỏi trùng lặp
const toUniqueQuestionList = (questions) => {
  const unique = [];
  const seen = new Set();

  questions.forEach((questionId) => {
    const trimmed = questionId?.toString().trim();
    if (!trimmed) {
      return;
    }

    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      unique.push(trimmed);
    }
  });

  return { unique, duplicates: questions.length - unique.length };
};

// Schema cơ bản cho bộ đề
const baseExamSchema = Joi.object({
  name: Joi.string().trim().min(3).max(120).required(),
  durationMinutes: Joi.alternatives()
    .try(Joi.number().integer().min(1).max(1440), Joi.string().trim())
    .required(),
  category: Joi.string()
    .valid(...CATEGORY_VALUES)
    .required(),
  questions: Joi.array()
    .items(Joi.string().trim().min(1).max(120))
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

    const parsedDuration = Number.parseInt(value.durationMinutes, 10);

    if (!Number.isInteger(parsedDuration) || parsedDuration < 1 || parsedDuration > 1440) {
      return helpers.error('any.invalid', {
        message: 'Thời gian làm bài phải là số phút hợp lệ (1 - 1440).',
      });
    }

    return {
      name: value.name.trim(),
      durationMinutes: parsedDuration,
      category: value.category,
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

// Schema đề trắc nghiệm - yêu cầu đúng 50 câu
export const createCourseExamSchema = baseExamSchema.custom((value, helpers) => {
  if ((value.questions ?? []).length !== MAX_QUESTIONS_PER_EXAM) {
    return helpers.error('any.invalid', {
      message: `Bộ đề trắc nghiệm phải chứa đúng ${MAX_QUESTIONS_PER_EXAM} câu hỏi.`,
    });
  }

  return value;
}, 'Yêu cầu đủ số câu hỏi cho bộ đề trắc nghiệm');

// Schema đề tự luận - không giới hạn số câu
export const createEssayExamSchema = baseExamSchema;

export default {
  createCourseExamSchema,
  createEssayExamSchema,
};
