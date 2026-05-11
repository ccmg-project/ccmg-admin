export const normalizeSpaces = (str) => {
    return (str || '').replace(/\s+/g, ' ').trim();
};

// Viết hoa ký tự đầu để đồng bộ dữ liệu khi gửi lên backend.
export const capitalizeFirstCharacter = (value) => {
    const text = value == null ? '' : String(value);
    if (!text) return '';

    const chars = Array.from(text);
    const [firstChar, ...restChars] = chars;
    return `${firstChar.toLocaleUpperCase('vi-VN')}${restChars.join('')}`;
};

export const normalizeQuestionContent = (value) => {
    const raw = value == null ? '' : String(value);
    const normalizedUnicode = raw.normalize('NFC');
    return normalizeSpaces(
        normalizedUnicode
            // Xử lý chuỗi escape từ dữ liệu import (ví dụ: "\n", "\t", "\r")
            .replace(/\\[nrt]/gi, ' ')
            // Bỏ dấu * để tránh khác biệt giả khi so nội dung
            .replace(/\*/g, ' ')
            // Bỏ ký tự ẩn có thể làm sai kiểm tra trùng
            .replace(/[\u200B-\u200D\u2060\uFEFF]/g, ' ')
    );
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

// Chuẩn hóa chuỗi để so trùng:
// - Bỏ dấu câu/ký tự đặc biệt dư thừa
// - Gộp khoảng trắng
// - Không phân biệt hoa thường
export const normalizeTextForDuplicateCompare = (value) => {
    const normalized = normalizeQuestionContent(value);
    if (!normalized) return '';

    return normalized
        .toLowerCase()
        .replace(/[\p{P}\p{S}]+/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
};

// Chuẩn hóa tìm kiếm theo cùng quy tắc với phần so trùng để đồng nhất kết quả.
export const normalizeTextForSearchCompare = (value) => normalizeTextForDuplicateCompare(value);

// Dùng chung cho các màn hình cần lọc theo nội dung câu hỏi.
export const matchesQuestionContentByKeyword = (content, keyword) => {
    const normalizedKeyword = normalizeTextForSearchCompare(keyword);
    if (!normalizedKeyword) return true;

    const normalizedContent = normalizeTextForSearchCompare(content);
    if (!normalizedContent) return false;

    return normalizedContent.includes(normalizedKeyword);
};

// Chuẩn hóa text đáp án và bỏ tiền tố nhãn (A., B., C., D...) nếu có.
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

// Chuẩn hóa danh sách đáp án để so sánh trùng (không phụ thuộc thứ tự).
export const normalizeOptionsForDuplicate = (options) => {
    if (!Array.isArray(options)) return [];

    return options
        .map((option, index) => {
            const optionKey =
                typeof option === 'string'
                    ? String.fromCharCode(65 + index)
                    : (option?.key || option?.label || String.fromCharCode(65 + index));
            const normalizedText = normalizeOptionText(
                typeof option === 'string' ? option : option?.text,
                optionKey
            );
            const text = normalizeTextForDuplicateCompare(normalizedText);
            if (!text) return null;

            return {
                key: String(optionKey || '').trim().toUpperCase(),
                text,
                isCorrect: typeof option === 'string' ? false : Boolean(option?.isCorrect),
            };
        })
        .filter(Boolean)
        .sort((a, b) => {
            const keyCompare = a.key.localeCompare(b.key, 'vi');
            if (keyCompare !== 0) return keyCompare;

            const textCompare = a.text.localeCompare(b.text, 'vi');
            if (textCompare !== 0) return textCompare;

            return Number(b.isCorrect) - Number(a.isCorrect);
        });
};

// Tạo key kiểm tra trùng cho câu hỏi theo nội dung đã chuẩn hóa.
// Giữ tham số `optionsArg` để tương thích ngược với các nơi gọi cũ.
export const buildQuestionDuplicateKey = (source, optionsArg) => {
    void optionsArg;
    const isSourceObject = source && typeof source === 'object' && !Array.isArray(source);
    const contentValue = isSourceObject ? source.content : source;

    const normalizedContent = normalizeTextForDuplicateCompare(contentValue);
    if (!normalizedContent) return '';
    return normalizedContent;
};

export const toSearchableString = (str) => {
    return (str || '').toLowerCase()
        .normalize('NFD') // Tách dấu
        .replace(/[\u0300-\u036f]/g, '') // Xóa dấu
        .replace(/đ/g, 'd').replace(/Đ/g, 'D') // Chuyển đ -> d
        .replace(/\s+/g, ' ') // Xóa khoảng trắng thừa
        .trim();
};

export const filterQuestionsByTerm = (questions, term) => {
    if (!term || !term.trim()) return questions;

    const rawTerm = normalizeTextForSearchCompare(term);

    const normalizedTerm = toSearchableString(rawTerm);

    return questions.filter(q => {
        // Tìm theo ID
        if (q.id && String(q.id).toLowerCase().includes(rawTerm)) return true;

        // Tìm theo Content (có dấu hoặc không dấu)
        const content = normalizeTextForSearchCompare(q.content || '');

        // Nếu term không có dấu (hoặc người dùng nhập không dấu), tìm trong chuỗi đã normalize (không dấu)
        if (rawTerm === normalizedTerm) {
            const contentNormalized = toSearchableString(content);
            if (contentNormalized.includes(normalizedTerm)) return true;
        }

        // Luôn tìm theo content gốc (có dấu, đã chuẩn hóa khoảng trắng)
        return content.includes(rawTerm);
    });
};
