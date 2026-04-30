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

// Chuẩn hóa chuyên đề (1-14).
export const parseTopicNumber = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 14) return null;
  return parsed;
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
  parseTopicNumber,
  parseQuestionStatus,
  getCellText,
  parseYesNoValue,
  parseImportFlag,
  parseYesNoOptional,
};
