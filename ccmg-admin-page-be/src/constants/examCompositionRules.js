// Quy tắc phân bổ câu hỏi cho bộ đề trắc nghiệm theo danh mục.
// Tách riêng khỏi service để khi thay đổi công thức chỉ cần cập nhật một nơi.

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
      Object.freeze({
        type: 'min_per_topic',
        topics: Object.freeze(buildTopicRange(1, 12)),
        min: 1,
      }),
      Object.freeze({
        type: 'min_total_in_topics',
        topics: Object.freeze([1, 2, 3]),
        min: 17,
      }),
    ]),
    randomPlan: Object.freeze([
      Object.freeze({
        type: 'min_per_topic',
        topics: Object.freeze(buildTopicRange(1, 12)),
        min: 1,
        label: 'mỗi chuyên đề từ 1 đến 12 có tối thiểu 1 câu',
      }),
      Object.freeze({
        type: 'pick_count_from_topics',
        topics: Object.freeze([1, 2, 3]),
        count: 14,
        label: 'bổ sung 14 câu từ chuyên đề 1 đến 3',
      }),
      Object.freeze({
        type: 'pick_count_from_topics',
        topics: Object.freeze(buildTopicRange(1, 12)),
        count: 14,
        label: 'bổ sung 14 câu còn lại từ chuyên đề 1 đến 12',
      }),
    ]),
  }),
  // Chuyên môn giữ cấu trúc cân bằng giữa hai chuyên đề 13 và 14.
  CHUYEN_MON: Object.freeze({
    total: 40,
    allowedTopics: Object.freeze([13, 14]),
    validationRules: Object.freeze([
      Object.freeze({
        type: 'exact_count_per_topic',
        topicCounts: Object.freeze({ 13: 20, 14: 20 }),
      }),
    ]),
    randomPlan: Object.freeze([
      Object.freeze({
        type: 'pick_count_from_topics',
        topics: Object.freeze([13]),
        count: 20,
        label: 'chọn 20 câu từ chuyên đề 13',
      }),
      Object.freeze({
        type: 'pick_count_from_topics',
        topics: Object.freeze([14]),
        count: 20,
        label: 'chọn 20 câu từ chuyên đề 14',
      }),
    ]),
  }),
});

export const normalizeExamCategory = (value) => {
  const normalized = String(value || '').trim().toUpperCase();
  if (normalized === 'CO_SO' || normalized === 'CHUYEN_MON') {
    return normalized;
  }
  return '';
};

export const getMultipleChoiceExamCompositionRule = (category) => {
  const normalizedCategory = normalizeExamCategory(category);
  return MULTIPLE_CHOICE_EXAM_COMPOSITION_RULES[normalizedCategory] || null;
};

export default {
  MULTIPLE_CHOICE_EXAM_COMPOSITION_RULES,
  normalizeExamCategory,
  getMultipleChoiceExamCompositionRule,
};
