export const normalizeSpaces = (str) => {
    return (str || '').replace(/\s+/g, ' ').trim();
};

export const normalizeQuestionContent = (value) => {
    const raw = value == null ? '' : String(value);
    return normalizeSpaces(
        raw
            // Handle escaped sequences from imported/raw text (e.g. "\n", "\t")
            .replace(/\\[nrt]/gi, ' ')
            // Remove invisible characters that can break duplicate checks
            .replace(/[\u200B-\u200D\uFEFF]/g, ' ')
    );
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

    const rawTerm = normalizeSpaces(term).toLowerCase();

    const normalizedTerm = toSearchableString(rawTerm);

    return questions.filter(q => {
        // Tìm theo ID
        if (q.id && String(q.id).toLowerCase().includes(rawTerm)) return true;

        // Tìm theo Content (có dấu hoặc không dấu)
        const content = normalizeSpaces(q.content || '').toLowerCase(); // Normalize content spaces

        // Nếu term không có dấu (hoặc người dùng nhập không dấu), tìm trong chuỗi đã normalize (không dấu)
        if (rawTerm === normalizedTerm) {
            const contentNormalized = toSearchableString(content);
            if (contentNormalized.includes(normalizedTerm)) return true;
        }

        // Luôn tìm theo content gốc (có dấu, đã chuẩn hóa khoảng trắng)
        return content.includes(rawTerm);
    });
};
