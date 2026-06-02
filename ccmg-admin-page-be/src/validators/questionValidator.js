// Validator cho câu hỏi trắc nghiệm
import Joi from 'joi';
import {
  capitalizeFirstCharacter,
  normalizeOptionText,
  normalizeQuestionContent,
} from '../utils/textSanitizer.js';

// Schema cho mỗi đáp án
const answerSchema = Joi.object({
  // Giữ _id đáp án để cập nhật đúng đáp án cũ thay vì tạo lại _id mới sau mỗi lần lưu.
  _id: Joi.string().trim().max(120).allow('').optional(),
  id: Joi.string().trim().max(120).allow('').optional(),
  optionId: Joi.string().trim().max(120).allow('').optional(),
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
  // Chỉ lưu key object trên S3 cho audio đáp án, không lưu full URL CDN.
  audioKey: Joi.string().trim().max(500).allow('').optional(),
});

const annotationSchema = Joi.object({
  // Cho phép chú thích dài theo đúng cụm văn bản được chọn, chỉ ràng buộc không rỗng sau khi trim.
  term: Joi.string().trim().min(1).required().messages({
    'string.empty': 'Thuật ngữ chú thích không được để trống.',
    'any.required': 'Thuật ngữ chú thích là bắt buộc.',
  }),
  dictionaryId: Joi.string().trim().allow('').optional(),
  startIndex: Joi.number().integer().min(0).optional(),
  endIndex: Joi.number().integer().greater(Joi.ref('startIndex')).optional(),
  field: Joi.string().trim().valid('content', 'option', 'explanation').optional().default('content'),
  optionIndex: Joi.number().integer().min(0).allow(null).optional(),
});

// Schema cơ bản cho câu hỏi
const baseSchema = Joi.object({
  id: Joi.string().trim().allow('', null),
  content: Joi.string().required().custom((value, helpers) => {
    // Chuẩn hóa khoảng trắng/ký tự ẩn rồi viết hoa ký tự đầu trước khi lưu.
    const normalized = capitalizeFirstCharacter(normalizeQuestionContent(value));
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
  topicNumber: Joi.number().integer().min(1).max(14).required().messages({
    'number.base': 'Chuyên đề phải là số từ 1 đến 14.',
    'number.min': 'Chuyên đề phải từ 1 đến 14.',
    'number.max': 'Chuyên đề phải từ 1 đến 14.',
    'any.required': 'Vui lòng chọn chuyên đề cho câu hỏi.',
  }),
  status: Joi.string().trim().valid('active', 'inactive', 'outDate').optional().messages({
    'any.only': 'Trạng thái câu hỏi chỉ nhận một trong các giá trị: active, inactive, outDate.',
  }),
  isLawUpdating: Joi.boolean().optional().default(false),
  isPriority: Joi.boolean().optional().default(false),
  annotations: Joi.array().items(annotationSchema).max(100).optional().default([]),
  explanation: Joi.string().allow('').default(''),
  youtubeUrl: Joi.string().trim().uri().allow('').default('').messages({
    'string.uri': 'Đường dẫn Youtube không hợp lệ.',
  }),
  // Chỉ lưu key object trên S3 thay vì full URL để dễ đổi CDN trong tương lai.
  audioKey: Joi.string().trim().max(500).allow('').default('').messages({
    'string.max': 'Khóa audio vượt quá độ dài cho phép.',
  }),
  // Marker nghiệp vụ cho lần commit voice: chỉ dùng để backend nhận biết submit tái tạo audio.
  voiceCommitMarker: Joi.string().trim().max(4000).allow('').optional().default(''),
});

// Chuyển index thành chữ cái (0 -> A, 1 -> B, ...)
const letterFromIndex = (index) => String.fromCharCode(65 + index);

const ANNOTATION_FIELD = {
  CONTENT: 'content',
  OPTION: 'option',
  EXPLANATION: 'explanation',
};

const normalizeAnnotationField = (value) => {
  if (value === ANNOTATION_FIELD.OPTION) return ANNOTATION_FIELD.OPTION;
  if (value === ANNOTATION_FIELD.EXPLANATION) return ANNOTATION_FIELD.EXPLANATION;
  return ANNOTATION_FIELD.CONTENT;
};

const normalizeOptionIndex = (value) => {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) return null;
  return parsed;
};

const getAnnotationSourceByField = (sources, field, optionIndex = null) => {
  if (field === ANNOTATION_FIELD.EXPLANATION) {
    return typeof sources.explanation === 'string' ? sources.explanation : '';
  }
  if (field === ANNOTATION_FIELD.OPTION) {
    const index = normalizeOptionIndex(optionIndex);
    if (index === null) return '';
    return typeof sources.options?.[index] === 'string' ? sources.options[index] : '';
  }
  return typeof sources.content === 'string' ? sources.content : '';
};

const normalizeAnnotations = (annotations = [], sources = {}) => {
  if (!Array.isArray(annotations)) return [];
  const usedRangesByField = new Map();
  const getUsedRanges = (fieldKey) => {
    if (!usedRangesByField.has(fieldKey)) {
      usedRangesByField.set(fieldKey, new Set());
    }
    return usedRangesByField.get(fieldKey);
  };

  return annotations
    .map((item) => {
      const field = normalizeAnnotationField(item?.field);
      const optionIndex = field === ANNOTATION_FIELD.OPTION
        ? normalizeOptionIndex(item?.optionIndex)
        : null;
      if (field === ANNOTATION_FIELD.OPTION && optionIndex === null) return null;

      const source = getAnnotationSourceByField(sources, field, optionIndex);
      const sourceLength = source.length;
      const sourceLower = source.toLowerCase();
      const fieldKey = field === ANNOTATION_FIELD.OPTION
        ? `${ANNOTATION_FIELD.OPTION}:${optionIndex}`
        : field;
      const usedRanges = getUsedRanges(fieldKey);

      const term = normalizeQuestionContent(item?.term);
      const dictionaryId = typeof item?.dictionaryId === 'string' ? item.dictionaryId.trim() : '';
      if (!term) return null;

      let startIndex = Number(item?.startIndex);
      let endIndex = Number(item?.endIndex);
      const hasValidRange =
        Number.isInteger(startIndex) &&
        Number.isInteger(endIndex) &&
        startIndex >= 0 &&
        endIndex > startIndex &&
        (!source || endIndex <= sourceLength);

      // Tương thích dữ liệu cũ chưa có range: tìm vị trí đầu tiên chưa dùng trong đúng vùng.
      if (!hasValidRange && source) {
        const termLower = term.toLowerCase();
        let searchFrom = 0;
        let foundRange = null;

        while (searchFrom < sourceLength) {
          const foundAt = sourceLower.indexOf(termLower, searchFrom);
          if (foundAt < 0) break;

          const candidateStart = foundAt;
          const candidateEnd = foundAt + term.length;
          const rangeKey = `${candidateStart}:${candidateEnd}`;

          if (!usedRanges.has(rangeKey)) {
            foundRange = { startIndex: candidateStart, endIndex: candidateEnd };
            break;
          }

          searchFrom = foundAt + 1;
        }

        if (foundRange) {
          startIndex = foundRange.startIndex;
          endIndex = foundRange.endIndex;
        }
      }

      if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex)) return null;
      if (startIndex < 0 || endIndex <= startIndex) return null;
      if (source && endIndex > sourceLength) return null;

      const rangeKey = `${startIndex}:${endIndex}`;
      if (usedRanges.has(rangeKey)) return null;
      usedRanges.add(rangeKey);

      const termFromRange = source
        ? normalizeQuestionContent(source.slice(startIndex, endIndex))
        : '';
      const normalizedTerm = termFromRange || term;
      if (!normalizedTerm) return null;

      const normalizedAnnotation = {
        term: normalizedTerm,
        dictionaryId,
        startIndex,
        endIndex,
        field,
      };
      if (field === ANNOTATION_FIELD.OPTION) {
        normalizedAnnotation.optionIndex = optionIndex;
      }
      return normalizedAnnotation;
    })
    .filter(Boolean)
    .sort((a, b) => {
      const order = {
        [ANNOTATION_FIELD.CONTENT]: 0,
        [ANNOTATION_FIELD.OPTION]: 1,
        [ANNOTATION_FIELD.EXPLANATION]: 2,
      };
      if (order[a.field] !== order[b.field]) return order[a.field] - order[b.field];
      if ((a.optionIndex ?? -1) !== (b.optionIndex ?? -1)) return (a.optionIndex ?? -1) - (b.optionIndex ?? -1);
      if (a.startIndex !== b.startIndex) return a.startIndex - b.startIndex;
      return a.endIndex - b.endIndex;
    });
};

// Chuẩn hóa audioKey để luôn lưu key object trên S3, kể cả khi client gửi full URL.
const normalizeAudioKeyInput = (value) => {
  const rawValue = String(value || '').trim();
  if (!rawValue) return '';

  if (/^https?:\/\//i.test(rawValue)) {
    try {
      const parsedUrl = new URL(rawValue);
      return String(parsedUrl.pathname || '').trim().replace(/^\/+/, '');
    } catch (error) {
      return '';
    }
  }

  return rawValue.replace(/^\/+/, '');
};

// Chuẩn hóa id đáp án trước khi ghi vào payload lưu Mongo.
const normalizeOptionDocumentIdInput = (value) => {
  const rawValue = String(value || '').trim();
  if (!rawValue) return '';
  return rawValue;
};

// Chuẩn hóa dữ liệu câu hỏi
const normalizeQuestionPayload = (value, helpers) => {
  // Chuẩn hóa các đáp án
  const options = (value.options || value.answers || []).map((answer, index) => ({
    ...(normalizeOptionDocumentIdInput(answer._id || answer.optionId || answer.id)
      ? { _id: normalizeOptionDocumentIdInput(answer._id || answer.optionId || answer.id) }
      : {}),
    key: answer.label?.toUpperCase() || answer.key?.toUpperCase() || letterFromIndex(index),
    text: normalizeOptionText(
      answer.text,
      answer.label?.toUpperCase() || answer.key?.toUpperCase() || letterFromIndex(index)
    ),
    isCorrect: Boolean(answer.isCorrect),
    audioKey: normalizeAudioKeyInput(answer.audioKey),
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

  const normalizedContent = capitalizeFirstCharacter(normalizeQuestionContent(value.content));
  const normalizedExplanation = typeof value.explanation === 'string' ? value.explanation : '';
  const normalizedOptionTexts = options.map((option) => option.text || '');

  return {
    id: value.id,
    content: normalizedContent,
    options: options,
    topicNumber: value.topicNumber,
    status: value.status,
    isLawUpdating: Boolean(value.isLawUpdating),
    isPriority: Boolean(value.isPriority),
    annotations: normalizeAnnotations(value.annotations, {
      content: normalizedContent,
      explanation: normalizedExplanation,
      options: normalizedOptionTexts,
    }),
    explanation: normalizedExplanation,
    youtubeUrl: value.youtubeUrl?.trim() || '',
    audioKey: normalizeAudioKeyInput(value.audioKey),
    // Giữ marker để service-layer dùng cho guard thay đổi nghiệp vụ, không dùng để lưu DB.
    voiceCommitMarker: String(value.voiceCommitMarker || '').trim(),
  };
};

export const createQuestionSchema = baseSchema.custom(normalizeQuestionPayload, 'Chuẩn hóa dữ liệu câu hỏi');

// Schema cập nhật chuyên đề hàng loạt cho câu hỏi trắc nghiệm.
export const bulkUpdateQuestionTopicSchema = Joi.object({
  questionIds: Joi.array()
    .items(
      Joi.string().trim().min(1).required().messages({
        'string.empty': 'ID câu hỏi không được để trống.',
        'string.min': 'ID câu hỏi không hợp lệ.',
      })
    )
    .min(1)
    .required()
    .messages({
      'array.base': 'Danh sách câu hỏi phải là mảng.',
      'array.min': 'Vui lòng chọn ít nhất 1 câu hỏi.',
      'any.required': 'Danh sách câu hỏi là bắt buộc.',
    }),
  topicNumber: Joi.number().integer().min(1).max(14).required().messages({
    'number.base': 'Chuyên đề phải là số nguyên từ 1 đến 14.',
    'number.min': 'Chuyên đề phải từ 1 đến 14.',
    'number.max': 'Chuyên đề phải từ 1 đến 14.',
    'any.required': 'Vui lòng chọn chuyên đề cần cập nhật.',
  }),
  // Cờ async cho phép chuyển xử lý sang job nền để tránh timeout khi danh sách lớn.
  async: Joi.boolean().optional(),
});

// Schema xóa nhanh nhiều câu hỏi trắc nghiệm theo danh sách id đã chọn trên giao diện.
export const bulkDeleteQuestionSchema = Joi.object({
  questionIds: Joi.array()
    .items(
      Joi.string().trim().min(1).required().messages({
        'string.empty': 'ID câu hỏi không được để trống.',
        'string.min': 'ID câu hỏi không hợp lệ.',
      })
    )
    .min(1)
    .required()
    .messages({
      'array.base': 'Danh sách câu hỏi phải là mảng.',
      'array.min': 'Vui lòng chọn ít nhất 1 câu hỏi để xóa.',
      'any.required': 'Danh sách câu hỏi là bắt buộc.',
    }),
  // Chuyên đề là metadata tùy chọn để hiển thị request duyệt rõ nghĩa hơn.
  topicNumber: Joi.number().integer().min(1).max(14).optional().messages({
    'number.base': 'Chuyên đề phải là số nguyên từ 1 đến 14.',
    'number.min': 'Chuyên đề phải từ 1 đến 14.',
    'number.max': 'Chuyên đề phải từ 1 đến 14.',
  }),
  // Cờ async cho phép chuyển xử lý sang job nền để tránh timeout khi danh sách lớn.
  async: Joi.boolean().optional(),
});

// Schema cập nhật trạng thái hàng loạt cho câu hỏi trắc nghiệm.
export const bulkUpdateQuestionStatusSchema = Joi.object({
  questionIds: Joi.array()
    .items(
      Joi.string().trim().min(1).required().messages({
        'string.empty': 'ID câu hỏi không được để trống.',
        'string.min': 'ID câu hỏi không hợp lệ.',
      })
    )
    .min(1)
    .required()
    .messages({
      'array.base': 'Danh sách câu hỏi phải là mảng.',
      'array.min': 'Vui lòng chọn ít nhất 1 câu hỏi.',
      'any.required': 'Danh sách câu hỏi là bắt buộc.',
    }),
  status: Joi.string().trim().valid('active', 'inactive', 'outDate').required().messages({
    'any.only': 'Trạng thái câu hỏi chỉ nhận một trong các giá trị: active, inactive, outDate.',
    'any.required': 'Vui lòng chọn trạng thái cần cập nhật.',
  }),
  // Cờ async cho phép chuyển xử lý sang job nền để tránh timeout khi danh sách lớn.
  async: Joi.boolean().optional(),
});

// Schema đồng bộ snapshot câu hỏi vào examhistories.
export const syncQuestionExamHistorySchema = Joi.object({
  // Mặc định chạy async để tránh timeout khi lịch sử thi lớn.
  async: Joi.boolean().optional(),
});

// Schema tạo job TTS để sinh audio mp3 từ nội dung câu hỏi.
export const createQuestionVoiceTtsJobSchema = Joi.object({
  // Điều kiện độ dài text theo loại mục tiêu:
  // - Question: giữ ngưỡng tối thiểu 5 ký tự như trước.
  // - Option: cho phép ngắn từ 1 ký tự để hỗ trợ đáp án dạng "50%", "20", "A", ...
  text: Joi.when('targetType', {
    is: 'option',
    then: Joi.string().trim().min(1).max(10000).required().messages({
      'string.empty': 'Nội dung đáp án không được để trống khi tạo giọng đọc.',
      'string.min': 'Nội dung đáp án quá ngắn để tạo giọng đọc.',
      'string.max': 'Nội dung đáp án vượt quá giới hạn cho phép của API giọng đọc.',
      'any.required': 'Thiếu nội dung đáp án để tạo giọng đọc.',
    }),
    otherwise: Joi.string().trim().min(5).max(10000).required().messages({
      'string.empty': 'Nội dung câu hỏi không được để trống khi tạo giọng đọc.',
      'string.min': 'Nội dung câu hỏi quá ngắn để tạo giọng đọc.',
      'string.max': 'Nội dung câu hỏi vượt quá giới hạn cho phép của API giọng đọc.',
      'any.required': 'Thiếu nội dung câu hỏi để tạo giọng đọc.',
    }),
  }),
  // voiceCode để trống sẽ dùng giọng mặc định từ biến môi trường backend.
  voiceCode: Joi.string().trim().max(120).allow('').optional().messages({
    'string.max': 'Mã giọng đọc vượt quá độ dài cho phép.',
  }),
  // Tốc độ đọc do người dùng chọn trên UI, giới hạn theo mức backend/provider hỗ trợ.
  speedRate: Joi.number().min(0.5).max(2).precision(2).optional().default(1).messages({
    'number.base': 'Tốc độ đọc phải là số.',
    'number.min': 'Tốc độ đọc không được nhỏ hơn 0.5.',
    'number.max': 'Tốc độ đọc không được lớn hơn 2.0.',
  }),
  // Bắt buộc questionId để tên file audio luôn đồng nhất theo ID câu hỏi.
  questionId: Joi.string().trim().min(1).max(120).required().messages({
    'string.empty': 'Thiếu ID câu hỏi để tạo giọng đọc.',
    'string.min': 'ID câu hỏi không hợp lệ.',
    'string.max': 'ID câu hỏi vượt quá độ dài cho phép.',
    'any.required': 'Thiếu ID câu hỏi để tạo giọng đọc.',
  }),
  // Cho phép tạo audio cho nội dung câu hỏi hoặc cho từng đáp án.
  targetType: Joi.string().trim().valid('question', 'option').default('question').optional(),
  optionId: Joi.when('targetType', {
    is: 'option',
    then: Joi.string().trim().min(1).max(120).required().messages({
      'string.empty': 'Thiếu ID đáp án để tạo giọng đọc.',
      'string.min': 'ID đáp án không hợp lệ.',
      'string.max': 'ID đáp án vượt quá độ dài cho phép.',
      'any.required': 'Thiếu ID đáp án để tạo giọng đọc.',
    }),
    otherwise: Joi.string().trim().allow('').optional(),
  }),
});

// Schema xác nhận commit audio từ job TTS lên S3 ở bước submit form.
export const commitQuestionVoiceTtsJobSchema = Joi.object({
  questionId: Joi.string().trim().min(1).max(120).required().messages({
    'string.empty': 'Thiếu ID câu hỏi để lưu audio.',
    'string.min': 'ID câu hỏi không hợp lệ.',
    'string.max': 'ID câu hỏi vượt quá độ dài cho phép.',
    'any.required': 'Thiếu ID câu hỏi để lưu audio.',
  }),
  // Commit theo đúng mục tiêu đã tạo preview để tránh ghi nhầm file.
  targetType: Joi.string().trim().valid('question', 'option').default('question').optional(),
  optionId: Joi.when('targetType', {
    is: 'option',
    then: Joi.string().trim().min(1).max(120).required().messages({
      'string.empty': 'Thiếu ID đáp án để lưu audio.',
      'string.min': 'ID đáp án không hợp lệ.',
      'string.max': 'ID đáp án vượt quá độ dài cho phép.',
      'any.required': 'Thiếu ID đáp án để lưu audio.',
    }),
    otherwise: Joi.string().trim().allow('').optional(),
  }),
});

// Schema upload audio thủ công để gắn vào câu hỏi hoặc đáp án.
export const uploadQuestionVoiceFileSchema = Joi.object({
  questionId: Joi.string().trim().min(1).max(120).required().messages({
    'string.empty': 'Thiếu ID câu hỏi để upload audio.',
    'string.min': 'ID câu hỏi không hợp lệ.',
    'string.max': 'ID câu hỏi vượt quá độ dài cho phép.',
    'any.required': 'Thiếu ID câu hỏi để upload audio.',
  }),
  targetType: Joi.string().trim().valid('question', 'option').default('question').optional(),
  optionId: Joi.when('targetType', {
    is: 'option',
    then: Joi.string().trim().min(1).max(120).required().messages({
      'string.empty': 'Thiếu ID đáp án để upload audio.',
      'string.min': 'ID đáp án không hợp lệ.',
      'string.max': 'ID đáp án vượt quá độ dài cho phép.',
      'any.required': 'Thiếu ID đáp án để upload audio.',
    }),
    otherwise: Joi.string().trim().allow('').optional(),
  }),
});

export default {
  createQuestionSchema,
  bulkUpdateQuestionTopicSchema,
  bulkDeleteQuestionSchema,
  bulkUpdateQuestionStatusSchema,
  syncQuestionExamHistorySchema,
  createQuestionVoiceTtsJobSchema,
  commitQuestionVoiceTtsJobSchema,
  uploadQuestionVoiceFileSchema,
};
