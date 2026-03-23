import Question from '../models/Question.js';
import Exam from '../models/Exam.js';
import { normalizeOptionText, normalizeQuestionContent } from '../utils/textSanitizer.js';
import { decodeTextWithAnnotationMarkup, encodeTextWithAnnotationMarkup } from '../utils/annotationMarkup.js';
import * as xlsx from 'xlsx';
import { randomUUID } from 'crypto';

const IMPORT_PREVIEW_TTL_MS = 30 * 60 * 1000;
const importPreviewStore = new Map();
const IMPORT_TEMPLATE_FILE_NAME = 'import_qbroker_template.xlsx';
const IMPORT_TEMPLATE_SHEET_NAME = 'Mau_Import';
const ANNOTATION_FIELD = {
  CONTENT: 'content',
  OPTION: 'option',
  EXPLANATION: 'explanation',
};

const getAnnotationsByField = (annotations = [], field, optionIndex = null) =>
  (Array.isArray(annotations) ? annotations : []).filter((item) => {
    if (item?.field !== field) return false;
    if (field !== ANNOTATION_FIELD.OPTION) return true;
    return normalizeOptionIndex(item?.optionIndex) === normalizeOptionIndex(optionIndex);
  });

const cleanupExpiredImportPreviews = () => {
  const now = Date.now();
  for (const [previewId, item] of importPreviewStore.entries()) {
    if (!item?.expiresAt || item.expiresAt <= now) {
      importPreviewStore.delete(previewId);
    }
  }
};

const saveImportPreview = (payload) => {
  cleanupExpiredImportPreviews();
  const previewId = randomUUID();
  const expiresAt = Date.now() + IMPORT_PREVIEW_TTL_MS;
  importPreviewStore.set(previewId, {
    ...payload,
    createdAt: Date.now(),
    expiresAt,
  });
  return { previewId, expiresAt };
};

const getImportPreview = (previewId) => {
  cleanupExpiredImportPreviews();
  return importPreviewStore.get(previewId) || null;
};

const removeImportPreview = (previewId) => {
  importPreviewStore.delete(previewId);
};

const sanitizeId = (value) => (typeof value === 'string' || typeof value === 'number' ? value.toString().trim() : '');

// Chuẩn hóa chuyên đề (1-14)
const parseTopicNumber = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 14) return null;
  return parsed;
};

const extractHeaderText = (value) => {
  if (value && typeof value === 'object') {
    if (typeof value.text === 'string') return value.text;
    if (Array.isArray(value.richText)) {
      return value.richText.map(item => item.text || '').join('');
    }
  }
  return value;
};

const normalizeHeader = (value) => {
  const rawValue = extractHeaderText(value);
  if (!rawValue) return '';
  return String(rawValue)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\uFEFF/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, '')
    .trim();
};

const doesHeaderMatchField = (headerKey, field) => {
  if (!headerKey) return false;

  if (field === 'correct') {
    return headerKey.includes('dapan') && headerKey.includes('dung');
  }
  if (field === 'options') {
    return headerKey.includes('dapan') && !headerKey.includes('dung');
  }
  if (field === 'topicNumber') {
    return headerKey.includes('chuyende') || (headerKey.includes('chuyen') && headerKey.includes('de'));
  }

  const headerAliases = {
    stt: ['stt', 'sothutu'],
    content: ['cauhoi', 'noidungcauhoi', 'question'],
    options: ['phuongan', 'traloi'],
    correct: ['dapandung', 'dapanchinhxac', 'correct'],
    explanation: ['giaithich', 'explanation'],
    isLawUpdating: ['suadoi', 'lawupdating', 'capnhat'],
    isPriority: ['uutien', 'priority'],
    topicNumber: ['chuyende', 'topicnumber', 'topic'],
    importFlag: ['import'],
  };

  const aliases = headerAliases[field] || [];
  if (aliases.some((alias) => headerKey === alias || headerKey.includes(alias))) {
    return true;
  }

  return false;
};

const normalizeKey = (value) => {
  if (!value) return '';
  return normalizeQuestionContent(value)
    .toLowerCase()
    .replace(/[^\w\s\u00C0-\u1EF9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const normalizeOptionsForDuplicate = (options) => {
  if (!Array.isArray(options)) return [];

  return options
    .map((option, index) => {
      const optionKey = option?.key || option?.label || String.fromCharCode(65 + index);
      const text = normalizeOptionText(option?.text, optionKey).toLowerCase();
      if (!text) return null;
      return {
        text,
        isCorrect: Boolean(option?.isCorrect),
      };
    })
    .filter(Boolean)
    .sort((a, b) => {
      const textCompare = a.text.localeCompare(b.text, 'vi');
      if (textCompare !== 0) return textCompare;
      return Number(b.isCorrect) - Number(a.isCorrect);
    });
};

const buildMultipleChoiceDuplicateKey = (content, options) => {
  const normalizedContent = normalizeQuestionContent(content).toLowerCase();
  if (!normalizedContent) return '';

  const normalizedOptions = normalizeOptionsForDuplicate(options);
  if (!normalizedOptions.length) return normalizedContent;

  const optionKey = normalizedOptions
    .map((option) => `${option.text}::${option.isCorrect ? '1' : '0'}`)
    .join('||');

  return `${normalizedContent}__opts__${optionKey}`;
};

const sanitizeMultipleChoiceOptions = (options) => {
  if (!Array.isArray(options)) return [];

  return options
    .map((option, index) => {
      const optionKey = option?.key || option?.label || String.fromCharCode(65 + index);
      return {
        ...option,
        key: optionKey,
        text: normalizeOptionText(option?.text, optionKey),
        isCorrect: Boolean(option?.isCorrect),
      };
    })
    .filter((option) => option.text);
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

const sanitizeAnnotations = (annotations = [], sources = {}) => {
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

      // Tương thích dữ liệu cũ chưa có range: tìm vị trí đầu tiên của term.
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

const getCellText = (value) => {
  if (value == null) return '';
  return String(value)
    .replace(/\uFEFF/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/[\u200B-\u200D\u2060]/g, '')
    .trim();
};

const parseYesNoValue = (value) => {
  const normalized = getCellText(value).toLowerCase();
  if (!normalized) return null;

  if (['yes', 'y', 'true', '1', 'co', 'có'].includes(normalized)) return true;
  if (['no', 'n', 'false', '0', 'khong', 'không'].includes(normalized)) return false;
  return null;
};

const parseImportFlag = (value) => {
  return parseYesNoValue(value);
};

const parseYesNoOptional = (value) => {
  const parsed = parseYesNoValue(value);
  if (parsed === null) {
    return getCellText(value) ? null : false;
  }
  return parsed;
};

const parseCorrectKey = (value) => {
  const text = getCellText(value).toUpperCase();
  if (!text) return null;
  const match = text.match(/[A-Z]/);
  return match ? match[0] : null;
};

const parseOptionsCell = (value) => {
  const raw = getCellText(value);
  if (!raw) return { options: [], error: 'Thiếu dữ liệu ở cột "Đáp án".' };

  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const options = [];
  const seenKeys = new Set();
  let current = null;
  let hasInvalidLine = false;

  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    const match = trimmed.match(/^([A-Z])\s*[.):-]\s*(.+)$/i);
    if (match) {
      if (current) options.push(current);
      const key = match[1].toUpperCase();
      const text = match[2].trim();

      if (!text) {
        hasInvalidLine = true;
        return;
      }

      if (seenKeys.has(key)) {
        hasInvalidLine = true;
        return;
      }

      seenKeys.add(key);
      current = { key, text };
      return;
    }

    if (!current) {
      hasInvalidLine = true;
      return;
    }

    current.text = `${current.text} ${trimmed}`.trim();
  });

  if (current) options.push(current);

  if (hasInvalidLine) {
    return { options: [], error: 'Sai cú pháp ở cột "Đáp án". Hãy dùng dạng A. ..., B. ...' };
  }

  if (options.length < 2) {
    return { options: [], error: 'Cột "Đáp án" cần tối thiểu 2 phương án.' };
  }

  const normalizedOptions = options.map((opt) => ({
    key: opt.key,
    text: normalizeOptionText(opt.text, opt.key),
  })).filter(opt => opt.text);

  if (normalizedOptions.length < 2) {
    return { options: [], error: 'Cột "Đáp án" có nội dung trống.' };
  }

  return { options: normalizedOptions, error: null };
};

const mapFirestoreDoc = (doc) => {
  if (!doc) return null;

  const decodedContent = decodeTextWithAnnotationMarkup(doc.content || '');
  const decodedExplanation = decodeTextWithAnnotationMarkup(doc.explanation || '');
  const decodedOptionEntries = Array.isArray(doc.options)
    ? doc.options.map((option, index) => {
      const decodedOption = decodeTextWithAnnotationMarkup(option?.text || '');
      return {
        option: {
          ...(typeof option?.toObject === 'function' ? option.toObject() : option),
          key: option?.key || String.fromCharCode(65 + index),
          text: decodedOption.text,
          isCorrect: Boolean(option?.isCorrect),
        },
        annotations: decodedOption.annotations,
      };
    })
    : [];
  const decodedOptions = decodedOptionEntries.map((entry) => entry.option);

  // Hợp nhất chú thích đã lưu + chú thích tách từ marker trong text.
  // Mục tiêu: nếu annotations bị thiếu nhưng text có marker {{term - id}} thì UI vẫn hiển thị đúng.
  const markerAnnotations = [
    ...decodedContent.annotations.map((item) => ({
      ...item,
      field: ANNOTATION_FIELD.CONTENT,
    })),
    ...decodedExplanation.annotations.map((item) => ({
      ...item,
      field: ANNOTATION_FIELD.EXPLANATION,
    })),
    ...decodedOptionEntries.flatMap((entry, optionIndex) =>
      entry.annotations.map((item) => ({
        ...item,
        field: ANNOTATION_FIELD.OPTION,
        optionIndex,
      }))
    ),
  ];

  const mergedAnnotationsMap = new Map();
  const pushAnnotation = (item) => {
    const field = normalizeAnnotationField(item?.field);
    const optionIndex = field === ANNOTATION_FIELD.OPTION ? normalizeOptionIndex(item?.optionIndex) : null;
    const startIndex = Number(item?.startIndex);
    const endIndex = Number(item?.endIndex);
    const term = normalizeQuestionContent(item?.term);
    const dictionaryId = typeof item?.dictionaryId === 'string' ? item.dictionaryId.trim() : '';
    if (!term) return;
    if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex) || startIndex < 0 || endIndex <= startIndex) {
      return;
    }

    const key = `${field}:${optionIndex ?? -1}:${startIndex}:${endIndex}`;
    const current = mergedAnnotationsMap.get(key);
    if (!current) {
      mergedAnnotationsMap.set(key, {
        term,
        dictionaryId,
        startIndex,
        endIndex,
        field,
        ...(field === ANNOTATION_FIELD.OPTION ? { optionIndex } : {}),
      });
      return;
    }

    // Ưu tiên giữ dictionaryId đã có; nếu thiếu thì bổ sung từ nguồn mới.
    if (!current.dictionaryId && dictionaryId) {
      current.dictionaryId = dictionaryId;
    }
  };

  (Array.isArray(doc.annotations) ? doc.annotations : []).forEach(pushAnnotation);
  markerAnnotations.forEach(pushAnnotation);

  const mergedAnnotations = Array.from(mergedAnnotationsMap.values()).sort((a, b) => {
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

  return {
    id: doc.id || doc._id,
    content: decodedContent.text,
    options: decodedOptions,
    annotations: mergedAnnotations,
    explanation: decodedExplanation.text,
    isLawUpdating: Boolean(doc.isLawUpdating),
    isPriority: Boolean(doc.isPriority),
    youtubeUrl: doc.youtubeUrl || '',
    category: doc.category,
    topicNumber: doc.topicNumber ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    lastEditedBy: doc.lastEditedBy || null,
  };
};

const buildImportTemplateWorkbookBuffer = () => {
  const sheetData = [
    ['STT', 'Câu Hỏi', 'Đáp án', 'Đáp án đúng', 'Giải thích', 'Sửa đổi', 'Ưu tiên', 'Chuyên đề', 'Import'],
    [
      1,
      'Theo quy định hiện hành, cơ quan nào có thẩm quyền xử phạt vi phạm hành chính?',
      'A. UBND cấp xã\nB. UBND cấp huyện\nC. UBND cấp tỉnh\nD. Cả ba đáp án trên tùy mức xử phạt',
      'D',
      'Căn cứ theo thẩm quyền xử phạt tại các văn bản pháp luật hiện hành.',
      'Yes',
      'No',
      1,
      'Yes',
    ],
    [
      2,
      'Dòng ví dụ để bỏ qua khi import.',
      'A. Phương án 1\nB. Phương án 2',
      'A',
      '',
      '',
      '',
      '',
      'No',
    ],
  ];

  const worksheet = xlsx.utils.aoa_to_sheet(sheetData);
  worksheet['!cols'] = [
    { wch: 8 },
    { wch: 58 },
    { wch: 60 },
    { wch: 12 },
    { wch: 55 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
  ];

  const workbook = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(workbook, worksheet, IMPORT_TEMPLATE_SHEET_NAME);
  return xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });
};

// Chuyển text thuần thành text có marker chú thích để lưu DB.
const buildStoredMultipleChoicePayload = ({
  content = '',
  explanation = '',
  options = [],
  annotations = [],
}) => {
  const contentAnnotations = getAnnotationsByField(annotations, ANNOTATION_FIELD.CONTENT);
  const explanationAnnotations = getAnnotationsByField(annotations, ANNOTATION_FIELD.EXPLANATION);

  const storedOptions = (Array.isArray(options) ? options : []).map((option, optionIndex) => ({
    ...option,
    text: encodeTextWithAnnotationMarkup(
      option?.text || '',
      getAnnotationsByField(annotations, ANNOTATION_FIELD.OPTION, optionIndex)
    ),
  }));

  return {
    content: encodeTextWithAnnotationMarkup(content, contentAnnotations),
    explanation: encodeTextWithAnnotationMarkup(explanation, explanationAnnotations),
    options: storedOptions,
  };
};

// Tạo câu hỏi trắc nghiệm
const questionService = {
  // Tạo file Excel mẫu cho chức năng import câu hỏi.
  generateMultipleChoiceImportTemplate() {
    return {
      fileName: IMPORT_TEMPLATE_FILE_NAME,
      buffer: buildImportTemplateWorkbookBuffer(),
    };
  },

  async createMultipleChoiceQuestion(category, payload, editorInfo = null) {
    const sanitizedCategory = sanitizeId(category);
    const sanitizedOptions = sanitizeMultipleChoiceOptions(payload.options);
    const correctOptionCount = sanitizedOptions.filter((option) => option.isCorrect).length;
    const hasTopicNumberInput = !(payload.topicNumber === null || payload.topicNumber === undefined || payload.topicNumber === '');
    const topicNumber = parseTopicNumber(payload.topicNumber);

    if (sanitizedOptions.length < 2 || correctOptionCount !== 1) {
      const error = new Error('Danh sách đáp án không hợp lệ sau chuẩn hóa.');
      error.status = 400;
      throw error;
    }

    if (hasTopicNumberInput && topicNumber === null) {
      const error = new Error('Vui lòng chọn chuyên đề (1-14).');
      error.status = 400;
      throw error;
    }

    const normalizedContent = normalizeQuestionContent(payload.content);
    const normalizedExplanation = typeof payload.explanation === 'string' ? payload.explanation : '';
    const sanitizedAnnotations = sanitizeAnnotations(payload.annotations, {
      content: normalizedContent,
      explanation: normalizedExplanation,
      options: sanitizedOptions.map((option) => option.text || ''),
    });
    if (!normalizedContent || normalizedContent.length < 5) {
      const error = new Error('Nội dung câu hỏi quá ngắn (tối thiểu 5 ký tự).');
      error.status = 400;
      throw error;
    }

    if (normalizedContent) {
      const exists = await this.checkDuplicateByContentAndOptions(
        sanitizedCategory,
        normalizedContent,
        sanitizedOptions,
      );
      if (exists) {
        const error = new Error('Câu hỏi trắc nghiệm này đã tồn tại (trùng nội dung và đáp án).');
        error.status = 409;
        throw error;
      }
    }

    const storedPayload = buildStoredMultipleChoicePayload({
      content: normalizedContent,
      explanation: normalizedExplanation,
      options: sanitizedOptions,
      annotations: sanitizedAnnotations,
    });

    const question = await Question.create({
      content: storedPayload.content,
      options: storedPayload.options,
      annotations: sanitizedAnnotations,
      explanation: storedPayload.explanation,
      isLawUpdating: Boolean(payload.isLawUpdating),
      isPriority: Boolean(payload.isPriority),
      youtubeUrl: payload.youtubeUrl || '',
      category: sanitizedCategory,
      topicNumber,
      ...(editorInfo ? { lastEditedBy: editorInfo } : {}),
    });

    return mapFirestoreDoc(question);
  },

  // Cập nhật câu hỏi trắc nghiệm
  async updateMultipleChoiceQuestion(category, questionId, payload, editorInfo = null) {
    const sanitizedCategory = sanitizeId(category);
    const sanitizedQuestionId = sanitizeId(questionId);
    const sanitizedOptions = sanitizeMultipleChoiceOptions(payload.options);
    const correctOptionCount = sanitizedOptions.filter((option) => option.isCorrect).length;
    const normalizedContent = normalizeQuestionContent(payload.content);
    const normalizedExplanation = typeof payload.explanation === 'string' ? payload.explanation : '';
    const sanitizedAnnotations = sanitizeAnnotations(payload.annotations, {
      content: normalizedContent,
      explanation: normalizedExplanation,
      options: sanitizedOptions.map((option) => option.text || ''),
    });
    const hasTopicNumberInput = !(payload.topicNumber === null || payload.topicNumber === undefined || payload.topicNumber === '');
    const topicNumber = parseTopicNumber(payload.topicNumber);

    if (sanitizedOptions.length < 2 || correctOptionCount !== 1) {
      const error = new Error('Danh sách đáp án không hợp lệ sau chuẩn hóa.');
      error.status = 400;
      throw error;
    }

    if (hasTopicNumberInput && topicNumber === null) {
      const error = new Error('Vui lòng chọn chuyên đề (1-14).');
      error.status = 400;
      throw error;
    }

    if (!normalizedContent || normalizedContent.length < 5) {
      const error = new Error('Nội dung câu hỏi quá ngắn (tối thiểu 5 ký tự).');
      error.status = 400;
      throw error;
    }

    if (normalizedContent) {
      const exists = await this.checkDuplicateByContentAndOptions(
        sanitizedCategory,
        normalizedContent,
        sanitizedOptions,
        sanitizedQuestionId
      );
      if (exists) {
        const error = new Error('Câu hỏi trắc nghiệm này đã tồn tại (trùng nội dung và đáp án).');
        error.status = 409;
        throw error;
      }
    }

    const storedPayload = buildStoredMultipleChoicePayload({
      content: normalizedContent,
      explanation: normalizedExplanation,
      options: sanitizedOptions,
      annotations: sanitizedAnnotations,
    });

    const question = await Question.findOneAndUpdate(
      { _id: sanitizedQuestionId },
      {
        content: storedPayload.content,
        options: storedPayload.options,
        annotations: sanitizedAnnotations,
        explanation: storedPayload.explanation,
        isLawUpdating: Boolean(payload.isLawUpdating),
        isPriority: Boolean(payload.isPriority),
        youtubeUrl: payload.youtubeUrl || '',
        category: sanitizedCategory,
        topicNumber,
        ...(editorInfo ? { lastEditedBy: editorInfo } : {}),
      },
      { new: true }
    );

    if (!question) {
      const error = new Error('Không tìm thấy câu hỏi.');
      error.status = 404;
      throw error;
    }

    return mapFirestoreDoc(question);
  },

  // Danh sách câu hỏi trắc nghiệm
  async listQuestions(category) {
    const sanitizedCategory = sanitizeId(category);

    const questions = await Question.find({ category: sanitizedCategory }).sort({ updatedAt: -1 });

    const examsMap = new Map();
    try {
      const exams = await Exam.find({ category: sanitizedCategory }, 'name questions');
      exams.forEach(exam => {
        const examName = exam.name || 'Không tên';
        if (Array.isArray(exam.questions)) {
          exam.questions.forEach(q => {
            const qId = q.questionId ? q.questionId.toString() : (q._id ? q._id.toString() : '');
            if (qId) {
              if (!examsMap.has(qId)) examsMap.set(qId, []);
              examsMap.get(qId).push(examName);
            }
          });
        }
      });
    } catch (err) {
      console.error('Error fetching exams for usage count:', err);
    }

    return questions.map(q => {
      const mapped = mapFirestoreDoc(q);
      mapped.usedInExams = examsMap.get(q.id) || [];
      return mapped;
    });
  },

  async getQuestionById(category, questionId) {
    const sanitizedCategory = sanitizeId(category);
    const sanitizedQuestionId = sanitizeId(questionId);

    if (!sanitizedCategory || !sanitizedQuestionId) {
      const error = new Error('Thiếu thông tin danh mục hoặc ID câu hỏi.');
      error.status = 400;
      throw error;
    }

    const question = await Question.findOne({ _id: sanitizedQuestionId, category: sanitizedCategory });
    if (!question) {
      const error = new Error('Không tìm thấy câu hỏi.');
      error.status = 404;
      throw error;
    }

    const mapped = mapFirestoreDoc(question);

    const examsMap = new Map();
    try {
      const exams = await Exam.find({ category: sanitizedCategory }, 'name questions');
      exams.forEach((exam) => {
        const examName = exam.name || 'Không tên';
        if (Array.isArray(exam.questions)) {
          exam.questions.forEach((q) => {
            const qId = q.questionId ? q.questionId.toString() : (q._id ? q._id.toString() : '');
            if (qId) {
              if (!examsMap.has(qId)) examsMap.set(qId, []);
              examsMap.get(qId).push(examName);
            }
          });
        }
      });
    } catch (err) {
      console.error('Error fetching exams for question detail usage:', err);
    }

    mapped.usedInExams = examsMap.get(mapped.id) || [];
    return mapped;
  },

  // Xóa câu hỏi trắc nghiệm
  async deleteQuestion(category, questionId) {
    const sanitizedQuestionId = sanitizeId(questionId);

    const question = await Question.findOneAndDelete({ _id: sanitizedQuestionId });
    if (!question) {
      const error = new Error('Không tìm thấy câu hỏi.');
      error.status = 404;
      throw error;
    }

    return { id: questionId };
  },

  // Kiểm tra xem nội dung có tồn tại trong danh mục hay không
  async checkContentExists(category, content, excludeId = null) {
    const sanitizedCategory = sanitizeId(category);
    const normalizedContent = normalizeQuestionContent(content);
    if (!sanitizedCategory || !normalizedContent) return false;

    const query = { category: sanitizedCategory };
    if (excludeId) query._id = { $ne: excludeId };

    const candidates = await Question.find(query, 'content');
    return candidates.some((item) => {
      const decodedContent = decodeTextWithAnnotationMarkup(item?.content || '').text;
      return normalizeQuestionContent(decodedContent).toLowerCase() === normalizedContent.toLowerCase();
    });
  },

  // Kiểm tra trùng câu hỏi trắc nghiệm theo nội dung + đáp án.
  async checkDuplicateByContentAndOptions(category, content, options, excludeId = null) {
    const sanitizedCategory = sanitizeId(category);
    const normalizedContent = normalizeQuestionContent(content);
    if (!sanitizedCategory || !normalizedContent) return false;

    const inputKey = buildMultipleChoiceDuplicateKey(normalizedContent, options);
    if (!inputKey) return false;

    const query = { category: sanitizedCategory };
    if (excludeId) query._id = { $ne: excludeId };

    const candidates = await Question.find(query, 'content options');

    return candidates.some((item) => {
      const decodedContent = decodeTextWithAnnotationMarkup(item?.content || '').text;
      const decodedOptions = Array.isArray(item?.options)
        ? item.options.map((option) => ({
          ...option,
          text: decodeTextWithAnnotationMarkup(option?.text || '').text,
        }))
        : [];
      const candidateKey = buildMultipleChoiceDuplicateKey(decodedContent, decodedOptions);
      return candidateKey && candidateKey === inputKey;
    });
  },

  // Kiểm tra xem nội dung có tồn tại trong danh mục hay không
  async checkBatchExistence(category, contents) {
    const sanitizedCategory = sanitizeId(category);
    const questions = await Question.find({ category: sanitizedCategory });

    const normalize = (str) => {
      if (!str) return '';
      return normalizeQuestionContent(str).toLowerCase()
        .replace(/[^\w\s\u00C0-\u1EF9]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    };

    const dbQuestionMap = new Map();
    questions.forEach(q => {
      if (q.content) {
        const decodedContent = decodeTextWithAnnotationMarkup(q.content || '').text;
        const key = normalize(decodedContent);
        if (key && !dbQuestionMap.has(key)) {
          dbQuestionMap.set(key, mapFirestoreDoc(q));
        }
      }
    });

    const found = [];
    const missing = [];

    contents.forEach(inputContent => {
      if (!inputContent) return;
      const searchKey = normalize(inputContent.toString());
      const matched = dbQuestionMap.get(searchKey);

      if (matched) {
        found.push(matched);
      } else {
        missing.push(inputContent);
      }
    });

    return { found, missing };
  },

  // Import câu hỏi trắc nghiệm từ file Excel/CSV
  async importMultipleChoiceFromSpreadsheet(category, fileBuffer, editorInfo = null, options = {}) {
    const sanitizedCategory = sanitizeId(category);
    if (!sanitizedCategory) {
      const error = new Error('Thiếu thông tin danh mục câu hỏi.');
      error.status = 400;
      throw error;
    }

    if (!fileBuffer || !(fileBuffer instanceof Buffer)) {
      const error = new Error('Không tìm thấy dữ liệu file cần import.');
      error.status = 400;
      throw error;
    }

    const persist = options?.persist !== false;
    const requestedSheetName = sanitizeId(options?.sheetName);

    const ensureColumnsFromCsv = (rowSet) => {
      const firstRow = rowSet[0] || [];
      if (firstRow.length === 1 && typeof firstRow[0] === 'string') {
        const headerText = firstRow[0];
        const delimiter = headerText.includes(';') ? ';' : (headerText.includes('\t') ? '\t' : null);
        if (delimiter) {
          const expectedLength = headerText.split(delimiter).length;
          return rowSet.map((row) => {
            if (!row || row.length === 0) return [];
            const raw = row[0] == null ? '' : String(row[0]);
            const parts = raw.split(delimiter);
            if (parts.length < expectedLength) {
              return [...parts, ...Array(expectedLength - parts.length).fill('')];
            }
            return parts;
          });
        }
      }
      return rowSet;
    };

    // Chuẩn hóa dữ liệu sheet và giữ thông tin dòng gốc + trạng thái ẩn dòng
    const buildSheetEntries = (worksheet) => {
      if (!worksheet?.['!ref']) return [];

      const range = xlsx.utils.decode_range(worksheet['!ref']);
      const hiddenRows = Array.isArray(worksheet['!rows']) ? worksheet['!rows'] : [];

      let sheetRows = xlsx.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
      if (!Array.isArray(sheetRows) || sheetRows.length === 0) return [];

      sheetRows = ensureColumnsFromCsv(sheetRows);

      return sheetRows.map((cells, rowOffset) => {
        const absoluteRowIndex = range.s.r + rowOffset;
        return {
          cells: Array.isArray(cells) ? cells : [],
          excelRowNumber: absoluteRowIndex + 1,
          isHidden: Boolean(hiddenRows[absoluteRowIndex]?.hidden),
        };
      });
    };

    const buildRowScore = (row) => {
      let score = 0;
      row.forEach((cell) => {
        const key = normalizeHeader(cell);
        if (!key) return;
        if (key.includes('stt')) score += 1;
        if (key.includes('cauhoi')) score += 2;
        if (key.includes('dapan') && !key.includes('dung')) score += 2;
        if (key.includes('dapan') && key.includes('dung')) score += 2;
        if (key.includes('giaithich')) score += 1;
        if (key.includes('suadoi')) score += 1;
        if (key.includes('uutien')) score += 1;
        if (key.includes('chuyende') || (key.includes('chuyen') && key.includes('de'))) score += 2;
        if (key.includes('import')) score += 1;
      });
      return score;
    };

    const detectHeaderIndex = (rowSet, scanLimit = 50) => {
      let bestIndex = 0;
      let bestScore = 0;

      for (let i = 0; i < Math.min(rowSet.length, scanLimit); i += 1) {
        const entry = rowSet[i] || {};
        if (entry.isHidden) continue;
        const row = entry.cells || [];
        const score = buildRowScore(row);
        if (score > bestScore) {
          bestScore = score;
          bestIndex = i;
        }
      }

      return { index: bestIndex, score: bestScore };
    };

    // Bật cellStyles để thư viện đọc được metadata dòng (bao gồm trạng thái ẩn)
    const workbook = xlsx.read(fileBuffer, { type: 'buffer', cellStyles: true });
    const sheetNames = workbook.SheetNames || [];
    if (sheetNames.length === 0) {
      const error = new Error('File import không có dữ liệu hợp lệ.');
      error.status = 400;
      throw error;
    }

    let rows = [];
    let headerIndex = 0;
    let bestScore = -1;
    let selectedSheetName = sheetNames[0];

    const candidateSheets = requestedSheetName ? [requestedSheetName] : sheetNames;

    if (requestedSheetName && !sheetNames.includes(requestedSheetName)) {
      const error = new Error('Sheet đã chọn không tồn tại trong file import.');
      error.status = 400;
      error.details = { availableSheets: sheetNames };
      throw error;
    }

    candidateSheets.forEach((name) => {
      const worksheet = workbook.Sheets[name];
      if (!worksheet) return;

      const sheetEntries = buildSheetEntries(worksheet);
      if (!Array.isArray(sheetEntries) || sheetEntries.length === 0) return;

      const detected = detectHeaderIndex(sheetEntries, 50);

      if (detected.score > bestScore) {
        bestScore = detected.score;
        headerIndex = detected.index;
        rows = sheetEntries;
        selectedSheetName = name;
      }
    });

    if (!Array.isArray(rows) || rows.length < 2) {
      const error = new Error('File import phải có ít nhất 1 dòng dữ liệu.');
      error.status = 400;
      throw error;
    }

    if (bestScore <= 0) {
      const error = new Error('Không tìm thấy dòng tiêu đề hợp lệ trong file import.');
      error.status = 400;
      error.details = { sheet: selectedSheetName };
      throw error;
    }

    const headerRow = rows[headerIndex]?.cells || [];
    const columnIndex = {};

    const applyHeaderScan = (row) => {
      row.forEach((header, index) => {
        const key = normalizeHeader(header);
        if (!key) return;

        if (columnIndex.stt === undefined && doesHeaderMatchField(key, 'stt')) columnIndex.stt = index;
        if (columnIndex.content === undefined && doesHeaderMatchField(key, 'content')) columnIndex.content = index;
        if (columnIndex.correct === undefined && doesHeaderMatchField(key, 'correct')) columnIndex.correct = index;
        if (columnIndex.options === undefined && doesHeaderMatchField(key, 'options')) columnIndex.options = index;
        if (columnIndex.explanation === undefined && doesHeaderMatchField(key, 'explanation')) columnIndex.explanation = index;
        if (columnIndex.isLawUpdating === undefined && doesHeaderMatchField(key, 'isLawUpdating')) columnIndex.isLawUpdating = index;
        if (columnIndex.isPriority === undefined && doesHeaderMatchField(key, 'isPriority')) columnIndex.isPriority = index;
        if (columnIndex.topicNumber === undefined && doesHeaderMatchField(key, 'topicNumber')) {
          columnIndex.topicNumber = index;
        }
        if (columnIndex.importFlag === undefined && doesHeaderMatchField(key, 'importFlag')) columnIndex.importFlag = index;
      });
    };

    applyHeaderScan(headerRow);

    // Fallback: quét thêm các dòng đầu nếu vẫn thiếu cột
    const fallbackScanRows = rows.slice(0, Math.min(rows.length, 20));
    fallbackScanRows.forEach((entry) => applyHeaderScan(entry?.cells || []));

    const requiredColumns = ['content', 'options', 'correct', 'topicNumber', 'importFlag'];
    const missingColumns = requiredColumns.filter((col) => columnIndex[col] === undefined);

    if (missingColumns.length > 0) {
      const columnLabels = {
        content: 'Câu Hỏi',
        options: 'Đáp án',
        correct: 'Đáp án đúng',
        topicNumber: 'Chuyên đề',
        importFlag: 'Import',
      };
      const missingLabels = missingColumns.map((key) => columnLabels[key] || key);
      const detectedHeaders = headerRow
        .map((cell) => extractHeaderText(cell))
        .filter((cell) => cell !== null && cell !== undefined && String(cell).trim() !== '')
        .map((cell) => String(cell).trim());
      const error = new Error(`File import thiếu các cột bắt buộc: ${missingLabels.join(', ')}.`);
      error.status = 400;
      error.details = {
        missing: missingLabels,
        detectedHeaders,
      };
      throw error;
    }

    const existingQuestions = await Question.find({ category: sanitizedCategory }, 'content');
    const existingKeys = new Set(
      existingQuestions
        .map((item) => normalizeKey(decodeTextWithAnnotationMarkup(item?.content || '').text))
        .filter(Boolean)
    );
    const seenKeys = new Set();

    const results = [];
    const importQueue = [];

    for (let i = headerIndex + 1; i < rows.length; i += 1) {
      const rowEntry = rows[i] || {};
      if (rowEntry.isHidden) continue;

      const row = rowEntry.cells || [];
      const isEmptyRow = row.every(cell => !getCellText(cell));
      if (isEmptyRow) continue;

      const rowIndex = Number.isInteger(rowEntry.excelRowNumber) ? rowEntry.excelRowNumber : (i + 1);
      const rawStt = columnIndex.stt !== undefined ? row[columnIndex.stt] : '';
      const stt = getCellText(rawStt) || `Dòng ${rowIndex}`;

      // Bỏ qua các dòng không phải dữ liệu câu hỏi thực
      // Chỉ khi có ít nhất 1 trong 3 cột cốt lõi (Câu hỏi/Đáp án/Đáp án đúng) mới xử lý tiếp
      const questionCoreIndexes = [columnIndex.content, columnIndex.options, columnIndex.correct]
        .filter((index) => index !== undefined);
      const hasQuestionData = questionCoreIndexes.some((index) => getCellText(row[index]));
      if (!hasQuestionData) {
        continue;
      }

      const importValue = parseImportFlag(row[columnIndex.importFlag]);
      if (importValue === null) {
        results.push({ rowIndex, stt, status: 'error', message: 'Cột "Import" phải là Yes hoặc No.' });
        continue;
      }

      if (!importValue) {
        results.push({ rowIndex, stt, status: 'skip', message: 'Bỏ qua (Import = No).' });
        continue;
      }

      const contentRaw = row[columnIndex.content];
      const content = normalizeQuestionContent(contentRaw);
      if (!content) {
        results.push({ rowIndex, stt, status: 'error', message: 'Thiếu nội dung ở cột "Câu Hỏi".' });
        continue;
      }

      const contentKey = normalizeKey(content);
      if (existingKeys.has(contentKey)) {
        results.push({ rowIndex, stt, status: 'error', message: 'Câu hỏi đã tồn tại trong hệ thống.' });
        continue;
      }

      if (seenKeys.has(contentKey)) {
        results.push({ rowIndex, stt, status: 'error', message: 'Câu hỏi bị trùng trong file import.' });
        continue;
      }

      const { options, error: optionError } = parseOptionsCell(row[columnIndex.options]);
      if (optionError) {
        results.push({ rowIndex, stt, status: 'error', message: optionError });
        continue;
      }

      const correctKey = parseCorrectKey(row[columnIndex.correct]);
      if (!correctKey) {
        results.push({ rowIndex, stt, status: 'error', message: 'Cột "Đáp án đúng" không hợp lệ.' });
        continue;
      }

      const normalizedOptions = options.map((opt) => ({
        key: opt.key,
        text: opt.text,
        isCorrect: opt.key === correctKey,
      }));

      if (!normalizedOptions.some(opt => opt.isCorrect)) {
        results.push({ rowIndex, stt, status: 'error', message: 'Đáp án đúng không khớp với danh sách đáp án.' });
        continue;
      }

      const warnings = [];

      const topicRawValue = row[columnIndex.topicNumber];
      const topicRawText = getCellText(topicRawValue);
      const topicNumber = parseTopicNumber(topicRawValue);
      if (!topicRawText && topicNumber === null) {
        warnings.push('Cột "Chuyên đề" trống, mặc định lưu null.');
      }
      if (topicRawText && topicNumber === null) {
        results.push({ rowIndex, stt, status: 'error', message: 'Chuyên đề phải là số từ 1 đến 14.' });
        continue;
      }

      const lawRawValue = columnIndex.isLawUpdating !== undefined ? row[columnIndex.isLawUpdating] : '';
      const lawRawText = getCellText(lawRawValue);
      const isLawUpdating = parseYesNoOptional(lawRawValue);
      if (columnIndex.isLawUpdating !== undefined && !lawRawText) {
        warnings.push('Cột "Sửa đổi" trống, mặc định lưu false.');
      }
      if (lawRawText && isLawUpdating === null) {
        results.push({ rowIndex, stt, status: 'error', message: 'Cột "Sửa đổi" chỉ nhận Yes hoặc No.' });
        continue;
      }

      const priorityRawValue = columnIndex.isPriority !== undefined ? row[columnIndex.isPriority] : '';
      const priorityRawText = getCellText(priorityRawValue);
      const isPriority = parseYesNoOptional(priorityRawValue);
      if (columnIndex.isPriority !== undefined && !priorityRawText) {
        warnings.push('Cột "Ưu tiên" trống, mặc định lưu false.');
      }
      if (priorityRawText && isPriority === null) {
        results.push({ rowIndex, stt, status: 'error', message: 'Cột "Ưu tiên" chỉ nhận Yes hoặc No.' });
        continue;
      }

      const explanationRaw = columnIndex.explanation !== undefined ? row[columnIndex.explanation] : '';
      const explanation = normalizeQuestionContent(explanationRaw);

      seenKeys.add(contentKey);
      importQueue.push({
        rowIndex,
        stt,
        payload: {
          content,
          options: normalizedOptions,
          explanation,
          isLawUpdating,
          isPriority,
          category: sanitizedCategory,
          topicNumber,
          ...(editorInfo ? { lastEditedBy: editorInfo } : {}),
        },
      });

      results.push({
        rowIndex,
        stt,
        status: warnings.length > 0 ? 'warning' : 'ok',
        message: warnings.length > 0 ? warnings.join(' ') : 'OK',
      });
    }

    const summary = {
      total: results.length,
      valid: results.filter(item => item.status === 'ok').length,
      savable: importQueue.length,
      warnings: results.filter(item => item.status === 'warning').length,
      skipped: results.filter(item => item.status === 'skip').length,
      errors: results.filter(item => item.status === 'error').length,
    };

    if (!persist) {
      return {
        summary,
        results,
        importQueue,
        category: sanitizedCategory,
        selectedSheet: selectedSheetName,
        availableSheets: sheetNames,
      };
    }



    let importedCount = 0;

    for (const item of importQueue) {
      const resultItem = results.find(
        (result) => result.rowIndex === item.rowIndex && (result.status === 'ok' || result.status === 'warning')
      );
      try {
        const payload = {
          ...item.payload,
          ...(editorInfo ? { lastEditedBy: editorInfo } : {}),
        };
        await Question.create(payload);
        importedCount += 1;
      } catch (error) {
        if (resultItem) {
          resultItem.status = 'error';
          resultItem.message = error.message || 'Không thể tạo câu hỏi.';
        }
      }
    }

    const persistedSummary = {
      total: results.length,
      imported: importedCount,
      valid: results.filter(item => item.status === 'ok').length,
      savable: results.filter(item => item.status === 'ok' || item.status === 'warning').length,
      warnings: results.filter(item => item.status === 'warning').length,
      skipped: results.filter(item => item.status === 'skip').length,
      errors: results.filter(item => item.status === 'error').length,
    };

    return {
      summary: persistedSummary,
      results,
      importQueue,
      category: sanitizedCategory,
      selectedSheet: selectedSheetName,
      availableSheets: sheetNames,
    };
  },

  // Quét file import để người dùng xem trước
  async previewMultipleChoiceImportFromSpreadsheet(category, fileBuffer, sheetName = '') {
    const scanResult = await this.importMultipleChoiceFromSpreadsheet(category, fileBuffer, null, {
      persist: false,
      sheetName,
    });

    const { previewId, expiresAt } = saveImportPreview({
      category: scanResult.category,
      importQueue: scanResult.importQueue,
      results: scanResult.results,
      selectedSheet: scanResult.selectedSheet || '',
    });

    return {
      previewId,
      expiresAt,
      category: scanResult.category,
      selectedSheet: scanResult.selectedSheet || '',
      availableSheets: scanResult.availableSheets || [],
      summary: scanResult.summary,
      results: scanResult.results,
    };
  },

  // Xác nhận lưu các câu hỏi hợp lệ từ phiên quét
  async confirmMultipleChoiceImportFromSpreadsheet(category, previewId, editorInfo = null) {
    const sanitizedCategory = sanitizeId(category);
    if (!sanitizedCategory) {
      const error = new Error('Thiếu thông tin danh mục câu hỏi.');
      error.status = 400;
      throw error;
    }

    const normalizedPreviewId = sanitizeId(previewId);
    if (!normalizedPreviewId) {
      const error = new Error('Thiếu mã phiên quét import.');
      error.status = 400;
      throw error;
    }

    const previewData = getImportPreview(normalizedPreviewId);
    if (!previewData) {
      const error = new Error('Phiên quét import không còn hiệu lực. Vui lòng quét lại file.');
      error.status = 404;
      throw error;
    }

    if (previewData.category !== sanitizedCategory) {
      const error = new Error('Danh mục xác nhận không khớp với phiên quét import.');
      error.status = 400;
      throw error;
    }

    const results = Array.isArray(previewData.results)
      ? previewData.results.map((item) => ({ ...item }))
      : [];
    const resultByRowIndex = new Map(results.map((item) => [item.rowIndex, item]));
    const existingQuestions = await Question.find({ category: sanitizedCategory }, 'content');
    const existingKeys = new Set(
      existingQuestions
        .map((item) => normalizeKey(decodeTextWithAnnotationMarkup(item?.content || '').text))
        .filter(Boolean)
    );
    const seenKeysInConfirm = new Set();

    let importedCount = 0;

    for (const item of previewData.importQueue || []) {
      const resultItem = resultByRowIndex.get(item.rowIndex);
      const payload = {
        ...item.payload,
        ...(editorInfo ? { lastEditedBy: editorInfo } : {}),
      };
      const contentKey = normalizeKey(payload.content);

      if (!contentKey) {
        if (resultItem) {
          resultItem.status = 'error';
          resultItem.message = 'Nội dung câu hỏi không hợp lệ khi xác nhận import.';
        }
        continue;
      }

      if (existingKeys.has(contentKey) || seenKeysInConfirm.has(contentKey)) {
        if (resultItem) {
          resultItem.status = 'error';
          resultItem.message = 'Câu hỏi đã tồn tại trong hệ thống tại thời điểm xác nhận.';
        }
        continue;
      }

      try {
        await Question.create(payload);
        importedCount += 1;
        existingKeys.add(contentKey);
        seenKeysInConfirm.add(contentKey);

        if (resultItem) {
          resultItem.message = 'Đã lưu';
        }
      } catch (error) {
        if (resultItem) {
          resultItem.status = 'error';
          resultItem.message = error.message || 'Không thể tạo câu hỏi.';
        }
      }
    }

    removeImportPreview(normalizedPreviewId);

    const summary = {
      total: results.length,
      imported: importedCount,
      valid: results.filter((item) => item.status === 'ok').length,
      savable: results.filter((item) => item.status === 'ok' || item.status === 'warning').length,
      warnings: results.filter((item) => item.status === 'warning').length,
      skipped: results.filter((item) => item.status === 'skip').length,
      errors: results.filter((item) => item.status === 'error').length,
    };

    return { summary, results };
  },

};

export default questionService;
