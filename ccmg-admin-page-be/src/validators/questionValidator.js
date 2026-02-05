// Validator cho câu hỏi trắc nghiệm
import Joi from 'joi';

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
  content: Joi.string().trim().min(5).required().messages({
    'string.empty': 'Nội dung câu hỏi không được để trống.',
    'string.min': 'Nội dung câu hỏi quá ngắn (tối thiểu 5 ký tự).',
    'any.required': 'Vui lòng nhập nội dung câu hỏi.',
  }),
  answers: Joi.array().items(answerSchema).min(2).max(10).required().messages({
    'array.min': 'Câu hỏi trắc nghiệm phải có ít nhất 2 lựa chọn.',
    'array.max': 'Câu hỏi trắc nghiệm không được quá 10 lựa chọn.',
    'any.required': 'Danh sách lựa chọn là bắt buộc.',
  }),
  correctLabel: Joi.string()
    .trim()
    .pattern(/^[A-Z]$/)
    .optional(),
  correctIndex: Joi.alternatives()
    .try(
      Joi.number().integer().min(0).max(9),
      Joi.string()
        .trim()
        .pattern(/^[0-9]$/)
    )
    .optional(),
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
  const answers = value.answers.map((answer, index) => ({
    label: answer.label?.toUpperCase() || letterFromIndex(index),
    text: answer.text.trim(),
    isCorrect: Boolean(answer.isCorrect),
  }));

  // Kiểm tra label trùng
  const duplicateLabels = answers.reduce((acc, answer) => {
    acc[answer.label] = (acc[answer.label] || 0) + 1;
    return acc;
  }, {});

  const hasDuplicate = Object.values(duplicateLabels).some((count) => count > 1);
  if (hasDuplicate) {
    return helpers.error('any.invalid', {
      message: 'Mỗi tùy chọn phải có nhãn (label) duy nhất.',
    });
  }

  // Xác định đáp án đúng
  let correctLabel = value.correctLabel?.toUpperCase();

  const providedCorrectIndex =
    typeof value.correctIndex === 'string'
      ? Number.parseInt(value.correctIndex, 10)
      : value.correctIndex;

  if (!correctLabel && Number.isInteger(providedCorrectIndex)) {
    correctLabel = answers[providedCorrectIndex]?.label;
  }

  if (!correctLabel) {
    const flagged = answers.filter((answer) => answer.isCorrect);
    if (flagged.length === 1) {
      correctLabel = flagged[0].label;
    }
  }

  if (!correctLabel) {
    return helpers.error('any.invalid', {
      message:
        'Cần xác định một đáp án đúng. Sử dụng "correctLabel", "correctIndex" hoặc đánh dấu isCorrect = true ở một tùy chọn.',
    });
  }

  const correctIndex = answers.findIndex((answer) => answer.label === correctLabel);
  if (correctIndex === -1) {
    return helpers.error('any.invalid', {
      message: 'Nhãn đáp án đúng không tồn tại trong danh sách tùy chọn.',
    });
  }

  const normalizedAnswers = answers.map(({ label, text }) => ({ label, text }));

  return {
    id: value.id,
    content: value.content,
    answers: normalizedAnswers,
    correctLabel,
    correctIndex: String(correctIndex),
    explanation: value.explanation?.trim() || '',
    youtubeUrl: value.youtubeUrl?.trim() || '',
  };
};

export const createQuestionSchema = baseSchema.custom(normalizeQuestionPayload, 'Chuẩn hóa dữ liệu câu hỏi');

export default {
  createQuestionSchema,
};
