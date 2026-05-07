export const EXAM_STATUS_OPTIONS = [
    { value: 'active', label: 'Active' },
    { value: 'inactive', label: 'Inactive' },
    { value: 'outDate', label: 'OutDate' },
];

export const EXAM_STATUS_LABEL_MAP = Object.freeze({
    active: 'Active',
    inactive: 'Inactive',
    outDate: 'OutDate',
});

const buildTopicRange = (start, end) => {
    const result = [];
    for (let value = start; value <= end; value += 1) {
        result.push(value);
    }
    return result;
};

export const MULTIPLE_CHOICE_EXAM_COMPOSITION_RULES = Object.freeze({
    CO_SO: Object.freeze({
        total: 40,
        allowedTopics: Object.freeze(buildTopicRange(1, 12)),
        validationRules: Object.freeze([
            Object.freeze({ type: 'min_per_topic', topics: Object.freeze(buildTopicRange(1, 12)), min: 1 }),
            Object.freeze({ type: 'min_total_in_topics', topics: Object.freeze([1, 2, 3]), min: 17 }),
        ]),
        randomLabel: 'Random theo công thức Cơ sở (12 + 14 + 14)',
    }),
    // Chuyên môn giữ cấu trúc cân bằng giữa hai chuyên đề 13 và 14.
    CHUYEN_MON: Object.freeze({
        total: 40,
        allowedTopics: Object.freeze([13, 14]),
        validationRules: Object.freeze([
            Object.freeze({ type: 'exact_count_per_topic', topicCounts: Object.freeze({ 13: 20, 14: 20 }) }),
        ]),
        randomLabel: 'Random theo công thức Chuyên môn (20 + 20)',
    }),
});

export const getMultipleChoiceExamCompositionRule = (category) => {
    const normalizedCategory = String(category || '').trim().toUpperCase();
    return MULTIPLE_CHOICE_EXAM_COMPOSITION_RULES[normalizedCategory] || null;
};
