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
    const rawTerm = term.toLowerCase().trim();
    const normalizedTerm = toSearchableString(rawTerm);

    return questions.filter(q => {
        // Tìm theo ID
        if (q.id && String(q.id).toLowerCase().includes(rawTerm)) return true;

        // Tìm theo Content (có dấu hoặc không dấu)
        const content = q.content || '';
        const contentRaw = content.toLowerCase();

        // Nếu term không có dấu, tìm trong chuỗi đã normalize
        if (rawTerm === normalizedTerm) {
            const contentNormalized = toSearchableString(content);
            if (contentNormalized.includes(normalizedTerm)) return true;
        }

        // Luôn tìm chính xác theo content gốc (hỗ trợ nhập có dấu)
        return contentRaw.includes(rawTerm);
    });
};
