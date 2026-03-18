export const normalizeQuestionContent = (value) => {
  const raw = value == null ? '' : String(value);

  return raw
    // Xử lý chuỗi escape từ dữ liệu import (ví dụ: "\n", "\t", "\r")
    .replace(/\\[nrt]/gi, ' ')
    // Bỏ dấu * để tránh khác biệt giả khi so nội dung
    .replace(/\*/g, ' ')
    // Bỏ ký tự ẩn có thể làm sai kiểm tra trùng
    .replace(/[\u200B-\u200D\uFEFF]/g, ' ')
    // Gộp mọi khoảng trắng (kể cả tab/xuống dòng) về 1 dấu cách
    .replace(/\s+/g, ' ')
    .trim();
};

// Chuẩn hóa text đáp án và bỏ tiền tố nhãn (A., B., C., D...) nếu có.
export const normalizeOptionText = (value, expectedKey = '') => {
  const normalized = normalizeQuestionContent(value);
  if (!normalized) return '';

  const ensureOptionEndingPeriod = (text) => {
    const normalizedText = normalizeQuestionContent(text);
    if (!normalizedText) return '';

    // Đã có dấu kết câu thì giữ nguyên.
    if (/[.!?…]$/.test(normalizedText)) return normalizedText;

    // Nếu cuối chuỗi là ngoặc/nháy thì kiểm tra ký tự liền trước.
    if (/[)\]"'»”]$/.test(normalizedText)) {
      const body = normalizedText.slice(0, -1).trimEnd();
      if (/[.!?…]$/.test(body)) return normalizedText;
    }

    return `${normalizedText}.`;
  };

  const key = String(expectedKey || '').trim().toUpperCase();
  if (key) {
    const keyRegex = new RegExp(`^\\(?\\s*${key}\\s*\\)?\\s*[.:)\\-–—]\\s*`, 'i');
    return ensureOptionEndingPeriod(normalized.replace(keyRegex, ''));
  }

  return ensureOptionEndingPeriod(
    normalized.replace(/^\(?\s*[A-Z]\s*\)?\s*[.:)\-–—]\s*/i, '')
  );
};

export default {
  normalizeQuestionContent,
  normalizeOptionText,
};
