/** Hằng số và quy tắc nghiệp vụ dùng chung cho module câu hỏi. */

/** Loại câu hỏi hỗ trợ trong hệ thống. */
export const QUESTION_TYPES = {
  MULTIPLE_CHOICE: 'multiple-choice',
  ESSAY: 'essay',
} as const;

/** Lĩnh vực câu hỏi. */
export const QUESTION_CATEGORIES = {
  CO_SO: 'CO_SO',
  CHUYEN_MON: 'CHUYEN_MON',
} as const;

/** Danh sách ngôn ngữ được hỗ trợ cho dữ liệu câu hỏi đa ngôn ngữ. */
export const SUPPORTED_LANGUAGES = [
  { code: 'vi', label: 'Tiếng Việt' },
  { code: 'en', label: 'English' },
] as const;

/** Option cho Select/Segmented filter lĩnh vực. */
export interface QuestionCategoryOption {
  value: string;
  label: string;
}

/** Danh sách lĩnh vực dùng cho filter/select. */
export const QUESTION_CATEGORY_OPTIONS: QuestionCategoryOption[] = [
  { value: QUESTION_CATEGORIES.CO_SO, label: 'Cơ sở' },
  { value: QUESTION_CATEGORIES.CHUYEN_MON, label: 'Chuyên môn' },
];

/** Định dạng file import câu hỏi được hỗ trợ. */
export const QUESTION_IMPORT_EXTENSIONS = ['.xlsx', '.xls', '.xlsm', '.xlsb', '.csv', '.tsv', '.ods'];
export const QUESTION_IMPORT_ACCEPT = QUESTION_IMPORT_EXTENSIONS.join(',');
export const QUESTION_IMPORT_HINT = `Hỗ trợ ${QUESTION_IMPORT_EXTENSIONS.join(', ')}`;

/** Option cho Select chuyên đề (1–14). */
export interface QuestionTopicOption {
  value: number;
  label: string;
}

/** Danh sách chuyên đề từ 1 đến 14. */
export const QUESTION_TOPICS: QuestionTopicOption[] = Array.from(
  { length: 14 },
  (_, index) => {
    const value = index + 1;
    return { value, label: `Chuyên đề ${value}` };
  },
);

/** Quy tắc phạm vi chuyên đề theo lĩnh vực. */
interface TopicRange {
  min: number;
  max: number;
}

/** Ràng buộc chuyên đề theo lĩnh vực để đồng bộ giữa form câu hỏi và kho câu hỏi tạo bộ đề. */
export const QUESTION_TOPIC_RULES_BY_CATEGORY: Readonly<Record<string, TopicRange>> = Object.freeze({
  CO_SO: Object.freeze({ min: 1, max: 12 }),
  CHUYEN_MON: Object.freeze({ min: 13, max: 14 }),
});

/** Lấy danh sách chuyên đề phù hợp theo lĩnh vực, trả toàn bộ nếu lĩnh vực không hợp lệ. */
export const getTopicOptionsByCategory = (
  category: string | null | undefined,
): QuestionTopicOption[] => {
  const normalizedCategory = String(category || '').trim().toUpperCase();
  const rule = QUESTION_TOPIC_RULES_BY_CATEGORY[normalizedCategory];
  if (!rule) {
    return QUESTION_TOPICS;
  }

  return QUESTION_TOPICS.filter(
    (topic) => topic.value >= rule.min && topic.value <= rule.max,
  );
};

/** Option cho Select trạng thái câu hỏi. */
export interface QuestionStatusOption {
  value: string;
  label: string;
}

/** Danh sách trạng thái câu hỏi. */
export const QUESTION_STATUS_OPTIONS: QuestionStatusOption[] = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'outDate', label: 'OutDate' },
];
