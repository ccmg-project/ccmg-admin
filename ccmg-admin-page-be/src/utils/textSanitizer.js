export const normalizeQuestionContent = (value) => {
  const raw = value == null ? '' : String(value);
  const normalizedUnicode = raw.normalize('NFC');

  return normalizedUnicode
    // Xử lý chuỗi escape từ dữ liệu import (ví dụ: "\n", "\t", "\r")
    .replace(/\\[nrt]/gi, ' ')
    // Bỏ dấu * để tránh khác biệt giả khi so nội dung
    .replace(/\*/g, ' ')
    // Bỏ ký tự ẩn có thể làm sai kiểm tra trùng
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, ' ')
    // Gộp mọi khoảng trắng (kể cả tab/xuống dòng) về 1 dấu cách
    .replace(/\s+/g, ' ')
    .trim();
};

// Viết hoa ký tự đầu tiên để thống nhất dữ liệu khi lưu.
export const capitalizeFirstCharacter = (value) => {
  const text = value == null ? '' : String(value);
  if (!text) return '';

  const chars = Array.from(text);
  const [firstChar, ...restChars] = chars;
  return `${firstChar.toLocaleUpperCase('vi-VN')}${restChars.join('')}`;
};

export const normalizeMultilineContent = (value) => {
  const raw = value == null ? '' : String(value);
  const normalizedUnicode = raw.normalize('NFC');

  return normalizedUnicode
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .trim();
};

export const normalizeHtmlContent = (value) => {
  const raw = value == null ? '' : String(value);

  return raw
    .normalize('NFC')
    .replace(/\u00A0/g, ' ')
    .replace(/&(nbsp|#160|#xA0);/gi, ' ')
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '');
};

// Chuẩn hóa text đáp án và bỏ tiền tố nhãn (A., B., C., D...) nếu có.
export const normalizeExplanationText = (value) => {
  const normalized = normalizeMultilineContent(value);
  if (!normalized) return '';

  const cleanedLines = [];
  let previousLineBlank = false;

  normalized.split('\n').forEach((rawLine) => {
    let line = String(rawLine || '').replace(/[ \t]+$/g, '');
    const trimmed = line.trim();

    if (/^[;\uFF1B]+$/.test(trimmed)) {
      line = '';
    } else if (/^[;\uFF1B]+\s+\S/.test(trimmed)) {
      line = trimmed.replace(/^[;\uFF1B]+\s+/, '');
    }

    if (!line.trim()) {
      if (!previousLineBlank && cleanedLines.length > 0) {
        cleanedLines.push('');
      }
      previousLineBlank = true;
      return;
    }

    cleanedLines.push(line);
    previousLineBlank = false;
  });

  return cleanedLines.join('\n').trim();
};

export const normalizeOptionText = (value, expectedKey = '') => {
  const normalized = normalizeQuestionContent(value);
  if (!normalized) return '';

  const ensureOptionEndingPeriod = (text) => {
    const normalizedText = normalizeQuestionContent(text);
    if (!normalizedText) return '';

    // Đảm bảo đáp án vừa đúng dấu câu, vừa viết hoa chữ cái đầu.
    if (/[.!?…]$/.test(normalizedText)) return capitalizeFirstCharacter(normalizedText);

    // Nếu cuối chuỗi là ngoặc/nháy thì kiểm tra ký tự liền trước.
    if (/[)\]"'»”]$/.test(normalizedText)) {
      const body = normalizedText.slice(0, -1).trimEnd();
      if (/[.!?…]$/.test(body)) return capitalizeFirstCharacter(normalizedText);
    }

    return capitalizeFirstCharacter(`${normalizedText}.`);
  };

  const key = String(expectedKey || '').trim().toUpperCase();
  if (key) {
    const keyRegex = new RegExp(`^\\(?\\s*${key}\\s*\\)?\\s*[.:)\\-\\u2013\\u2014]\\s*`, 'i');
    return ensureOptionEndingPeriod(normalized.replace(keyRegex, ''));
  }

  return ensureOptionEndingPeriod(
    normalized.replace(/^\(?\s*[A-Z]\s*\)?\s*[.:)\-\u2013\u2014]\s*/i, '')
  );
};

export default {
  capitalizeFirstCharacter,
  normalizeQuestionContent,
  normalizeMultilineContent,
  normalizeHtmlContent,
  normalizeExplanationText,
  normalizeOptionText,
};
