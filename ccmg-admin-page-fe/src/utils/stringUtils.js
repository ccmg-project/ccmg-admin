export const normalizeSpaces = (str) => {
    return (str || '').replace(/\s+/g, ' ').trim();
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

    // Normalize spaces for flexible search (preserving accents)
    const rawTerm = normalizeSpaces(term).toLowerCase();

    // Normalize for accent-less search
    const normalizedTerm = toSearchableString(rawTerm);

    return questions.filter(q => {
        // Tìm theo ID
        if (q.id && String(q.id).toLowerCase().includes(rawTerm)) return true;

        // Tìm theo Content (có dấu hoặc không dấu)
        const content = normalizeSpaces(q.content || '').toLowerCase(); // Normalize content spaces too

        // Nếu term không có dấu (hoặc người dùng nhập không dấu), tìm trong chuỗi đã normalize (không dấu)
        if (rawTerm === normalizedTerm) {
            const contentNormalized = toSearchableString(content);
            if (contentNormalized.includes(normalizedTerm)) return true;
        }

        // Luôn tìm theo content gốc (có dấu, đã chuẩn hóa khoảng trắng)
        return content.includes(rawTerm);
    });
};
