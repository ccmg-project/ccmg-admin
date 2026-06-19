/** Hằng số và quy tắc nghiệp vụ dùng chung cho module bộ đề thi. */

/** Trạng thái bộ đề thi hiển thị trên giao diện quản trị. */
export type ExamStatus = 'active' | 'inactive' | 'outDate';

/** Option cho Select/Segmented filter trạng thái bộ đề. */
export interface ExamStatusOption {
  value: ExamStatus;
  label: string;
}

export const EXAM_STATUS_OPTIONS: ExamStatusOption[] = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'outDate', label: 'OutDate' },
];

/** Map trạng thái sang nhãn hiển thị. */
export const EXAM_STATUS_LABEL_MAP: Record<ExamStatus, string> = Object.freeze({
  active: 'Active',
  inactive: 'Inactive',
  outDate: 'OutDate',
});

/** Danh sách giá trị trạng thái hợp lệ để dùng cho validation. */
export const EXAM_STATUS_VALUES: ExamStatus[] = EXAM_STATUS_OPTIONS.map(
  (option) => option.value,
);

// --- Quy tắc cấu trúc bộ đề trắc nghiệm ---

/** Loại validation cho quy tắc phân bổ chuyên đề. */
type CompositionValidationRule =
  | { type: 'min_per_topic'; topics: readonly number[]; min: number }
  | { type: 'min_total_in_topics'; topics: readonly number[]; min: number }
  | { type: 'exact_count_per_topic'; topicCounts: Readonly<Record<number, number>> };

/** Quy tắc cấu trúc bộ đề trắc nghiệm theo danh mục. */
export interface ExamCompositionRule {
  total: number;
  allowedTopics: readonly number[];
  validationRules: readonly CompositionValidationRule[];
  randomLabel: string;
}

/** Tạo dải số chuyên đề liên tục từ start đến end. */
const buildTopicRange = (start: number, end: number): number[] => {
  const result: number[] = [];
  for (let value = start; value <= end; value += 1) {
    result.push(value);
  }
  return result;
};

/** Quy tắc phân bổ chuyên đề theo từng danh mục bộ đề. */
export const MULTIPLE_CHOICE_EXAM_COMPOSITION_RULES: Readonly<
  Record<string, ExamCompositionRule>
> = Object.freeze({
  CO_SO: Object.freeze({
    total: 40,
    allowedTopics: Object.freeze(buildTopicRange(1, 12)),
    validationRules: Object.freeze([
      Object.freeze({ type: 'min_per_topic' as const, topics: Object.freeze(buildTopicRange(1, 12)), min: 1 }),
      Object.freeze({ type: 'min_total_in_topics' as const, topics: Object.freeze([1, 2, 3]), min: 17 }),
    ]),
    randomLabel: 'Random theo công thức Cơ sở (12 + 14 + 14)',
  }),
  /* Chuyên môn giữ cấu trúc cân bằng giữa hai chuyên đề 13 và 14. */
  CHUYEN_MON: Object.freeze({
    total: 40,
    allowedTopics: Object.freeze([13, 14]),
    validationRules: Object.freeze([
      Object.freeze({
        type: 'exact_count_per_topic' as const,
        topicCounts: Object.freeze({ 13: 20, 14: 20 }),
      }),
    ]),
    randomLabel: 'Random theo công thức Chuyên môn (20 + 20)',
  }),
});

/** Lấy quy tắc phân bổ chuyên đề theo danh mục, trả null nếu không hợp lệ. */
export const getMultipleChoiceExamCompositionRule = (
  category: string | null | undefined,
): ExamCompositionRule | null => {
  const normalizedCategory = String(category || '').trim().toUpperCase();
  return MULTIPLE_CHOICE_EXAM_COMPOSITION_RULES[normalizedCategory] || null;
};
