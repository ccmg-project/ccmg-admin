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

// Chuẩn hóa danh sách đáp án, chỉ tạo mặc định 4 đáp án rỗng NẾU mảng ban đầu trống.
export const ensureMinimumQuestionOptions = (
  options: Partial<QuestionOption>[] = [],
  minimumLength = 4
): QuestionOption[] => {
  const normalizedOptions = options.map((option) => ({
    ...option,
    id: option.id || createQuestionOptionId(),
    label: option.label ?? null,
    text: option.text ?? '',
    isCorrect: Boolean(option.isCorrect),
  }));

  // Nếu đã có dữ liệu đáp án từ backend (khi chỉnh sửa), giữ nguyên số lượng đáp án của data, KHÔNG thêm bớt
  if (normalizedOptions.length > 0) {
    return normalizedOptions;
  }

  // Nếu là câu hỏi mới tinh (mảng rỗng), tạo sẵn 4 đáp án rỗng
  while (normalizedOptions.length < minimumLength) {
    normalizedOptions.push(createEmptyQuestionOption());
  }

  return normalizedOptions;
};
