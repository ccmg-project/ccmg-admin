// Chuẩn hóa ID, hỗ trợ cả ObjectId để tránh mất targetId khi đối chiếu dữ liệu.
export const sanitizeId = (value) => {
  if (value === null || value === undefined) return '';

  if (typeof value === 'string' || typeof value === 'number') {
    return value.toString().trim();
  }

  if (typeof value === 'object') {
    if (typeof value.toHexString === 'function') {
      return value.toHexString().trim();
    }

    if (typeof value.toString === 'function') {
      const normalized = value.toString().trim();
      if (normalized && normalized !== '[object Object]') {
        return normalized;
      }
    }
  }

  return '';
};

export const QUESTION_STATUS = Object.freeze({
  ACTIVE: 'active',
  INACTIVE: 'inactive',
  OUT_DATE: 'outDate',
});

export const QUESTION_STATUS_VALUES = Object.freeze([
  QUESTION_STATUS.ACTIVE,
  QUESTION_STATUS.INACTIVE,
  QUESTION_STATUS.OUT_DATE,
]);

export const QUESTION_TOPIC_RULES_BY_CATEGORY = Object.freeze({
  CO_SO: Object.freeze({ min: 1, max: 12 }),
  CHUYEN_MON: Object.freeze({ min: 13, max: 14 }),
});

// Chuẩn hóa chuyên đề (1-14).
export const parseTopicNumber = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 14) return null;
  return parsed;
};

// Chuẩn hóa mã danh mục để kiểm tra ràng buộc chuyên đề theo đúng nghiệp vụ.
export const normalizeQuestionCategory = (value) => {
  const normalized = sanitizeId(value).toUpperCase();
  if (normalized === 'CO_SO') return 'CO_SO';
  if (normalized === 'CHUYEN_MON') return 'CHUYEN_MON';
  return '';
};

export const getQuestionTopicRuleByCategory = (category) => {
  const normalizedCategory = normalizeQuestionCategory(category);
  return QUESTION_TOPIC_RULES_BY_CATEGORY[normalizedCategory] || null;
};

export const isTopicNumberAllowedForCategory = (category, topicNumber) => {
  const parsedTopicNumber = parseTopicNumber(topicNumber);
  if (parsedTopicNumber === null) return true;

  const rule = getQuestionTopicRuleByCategory(category);
  if (!rule) return false;

  return parsedTopicNumber >= rule.min && parsedTopicNumber <= rule.max;
};

export const assertTopicNumberAllowedForCategory = (category, topicNumber, options = {}) => {
  const parsedTopicNumber = parseTopicNumber(topicNumber);
  if (parsedTopicNumber === null) return;

  const normalizedCategory = normalizeQuestionCategory(category);
  const rule = getQuestionTopicRuleByCategory(normalizedCategory);
  if (!rule) {
    const error = new Error('Danh mục câu hỏi không hợp lệ để kiểm tra chuyên đề.');
    error.status = 400;
    throw error;
  }

  if (parsedTopicNumber < rule.min || parsedTopicNumber > rule.max) {
    const label = normalizedCategory === 'CO_SO' ? 'Cơ sở' : 'Chuyên môn';
    const prefix = sanitizeId(options?.prefixMessage);
    const error = new Error(
      `${prefix || 'Chuyên đề không phù hợp.'} Danh mục ${label} chỉ nhận chuyên đề từ ${rule.min} đến ${rule.max}.`
    );
    error.status = 400;
    throw error;
  }
};

// Chuẩn hóa trạng thái câu hỏi theo bộ giá trị nghiệp vụ dùng chung.
export const parseQuestionStatus = (value, options = {}) => {
  const defaultValue = Object.prototype.hasOwnProperty.call(options, 'defaultValue')
    ? options.defaultValue
    : QUESTION_STATUS.ACTIVE;
  if (value === null || value === undefined || value === '') {
    return sanitizeId(defaultValue);
  }

  const normalized = sanitizeId(value);
  if (!normalized) return sanitizeId(defaultValue);
  if (!QUESTION_STATUS_VALUES.includes(normalized)) return null;
  return normalized;
};

export const getCellText = (value) => {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/\uFEFF/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/[\u200B-\u200D\u2060]/g, '')
    .trim();
};

export const parseYesNoValue = (value) => {
  const normalizedValue = getCellText(value).toLowerCase();
  if (!normalizedValue) return null;
  if (['yes', 'y', 'true', '1', 'co', 'có'].includes(normalizedValue)) return true;
  if (['no', 'n', 'false', '0', 'khong', 'không'].includes(normalizedValue)) return false;
  return null;
};

export const parseImportFlag = (value) => parseYesNoValue(value);

export const parseYesNoOptional = (value) => {
  const parsed = parseYesNoValue(value);
  if (parsed === null) {
    return getCellText(value) ? null : false;
  }
  return parsed;
};

export default {
  sanitizeId,
  QUESTION_STATUS,
  QUESTION_STATUS_VALUES,
  QUESTION_TOPIC_RULES_BY_CATEGORY,
  parseTopicNumber,
  normalizeQuestionCategory,
  getQuestionTopicRuleByCategory,
  isTopicNumberAllowedForCategory,
  assertTopicNumberAllowedForCategory,
  parseQuestionStatus,
  getCellText,
  parseYesNoValue,
  parseImportFlag,
  parseYesNoOptional,
};
