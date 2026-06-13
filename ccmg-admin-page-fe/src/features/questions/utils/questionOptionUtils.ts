import type { QuestionOption } from '../types';

// Tạo id cục bộ đủ ổn định cho option mới trong một phiên chỉnh sửa form.
const createQuestionOptionId = () => (
  `opt-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`
);

// Tạo đáp án rỗng theo shape chuẩn của form câu hỏi trắc nghiệm.
export const createEmptyQuestionOption = (): QuestionOption => ({
  id: createQuestionOptionId(),
  text: '',
  isCorrect: false,
  label: null,
});

// Bổ sung option rỗng để câu hỏi trắc nghiệm luôn có đủ số đáp án tối thiểu.
export const ensureMinimumQuestionOptions = (
  options: Partial<QuestionOption>[] = [],
  minimumLength = 4
): QuestionOption[] => {
  const normalizedOptions = options.map((option) => ({
    id: option.id || createQuestionOptionId(),
    label: option.label ?? null,
    text: option.text ?? '',
    isCorrect: Boolean(option.isCorrect),
  }));

  while (normalizedOptions.length < minimumLength) {
    normalizedOptions.push(createEmptyQuestionOption());
  }

  return normalizedOptions.slice(0, minimumLength);
};
