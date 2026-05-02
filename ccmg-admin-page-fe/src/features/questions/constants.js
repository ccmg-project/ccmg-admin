// Constants cho module câu hỏi

// Loại câu hỏi
export const QUESTION_TYPES = {
    MULTIPLE_CHOICE: 'multiple-choice',  // Trắc nghiệm
    ESSAY: 'essay',                      // Tự luận
};

// Lĩnh vực câu hỏi
export const QUESTION_CATEGORIES = {
    CO_SO: 'CO_SO',             // Kiến thức cơ sở
    CHUYEN_MON: 'CHUYEN_MON',   // Kiến thức chuyên môn
};

// Danh sách category dùng chung cho filter/select
export const QUESTION_CATEGORY_OPTIONS = [
    { value: QUESTION_CATEGORIES.CO_SO, label: 'Cơ sở' },
    { value: QUESTION_CATEGORIES.CHUYEN_MON, label: 'Chuyên môn' },
];

// Định dạng file import câu hỏi được hỗ trợ
export const QUESTION_IMPORT_EXTENSIONS = ['.xlsx', '.xls', '.xlsm', '.xlsb', '.csv', '.tsv', '.ods'];
export const QUESTION_IMPORT_ACCEPT = QUESTION_IMPORT_EXTENSIONS.join(',');
export const QUESTION_IMPORT_HINT = `Hỗ trợ ${QUESTION_IMPORT_EXTENSIONS.join(', ')}`;

// Danh sách chuyên đề (1-14)
export const QUESTION_TOPICS = Array.from({ length: 14 }, (_, index) => {
    const value = index + 1;
    return { value, label: `Chuyên đề ${value}` };
});

// Quy tắc chuyên đề theo lĩnh vực để đồng bộ giữa form câu hỏi và kho câu hỏi tạo bộ đề.
export const QUESTION_TOPIC_RULES_BY_CATEGORY = Object.freeze({
    CO_SO: Object.freeze({ min: 1, max: 12 }),
    CHUYEN_MON: Object.freeze({ min: 13, max: 14 }),
});

export const getTopicOptionsByCategory = (category) => {
    const normalizedCategory = String(category || '').trim().toUpperCase();
    const rule = QUESTION_TOPIC_RULES_BY_CATEGORY[normalizedCategory];
    if (!rule) {
        return QUESTION_TOPICS;
    }

    return QUESTION_TOPICS.filter((topic) => topic.value >= rule.min && topic.value <= rule.max);
};

export const QUESTION_STATUS_OPTIONS = [
    { value: 'active', label: 'Active' },
    { value: 'inactive', label: 'Inactive' },
    { value: 'outDate', label: 'OutDate' },
];

// Nhóm câu hỏi tự luận
export const ESSAY_GROUPS = {
    KIEN_THUC_CO_SO: 'Kiến thức cơ sở',
    KIEN_THUC_CHUYEN_MON: 'Kiến thức chuyên môn',
};
