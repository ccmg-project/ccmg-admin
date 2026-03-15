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

export default {
  normalizeQuestionContent,
};
