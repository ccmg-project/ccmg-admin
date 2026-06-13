import { useCallback, useMemo, useReducer } from 'react';
import { createEmptyQuestionOption } from '../features/questions/utils/questionOptionUtils';
import type { QuestionDraft } from '../features/questions/types';

type QuestionState = {
  questions: QuestionDraft[];
  activeTab: 'question-list' | 'add-question';
  draft: QuestionDraft | null;
  editingQuestionId: string | null;
};

type QuestionAction =
  | { type: 'SET_QUESTIONS'; payload: QuestionDraft[] }
  | { type: 'SET_ACTIVE_TAB'; payload: QuestionState['activeTab'] }
  | { type: 'SET_DRAFT'; payload: QuestionDraft | null }
  | { type: 'SAVE_QUESTION'; payload: QuestionDraft }
  | { type: 'DELETE_QUESTION'; payload: string }
  | { type: 'START_EDIT'; payload: QuestionDraft }
  | { type: 'RESET_DRAFT' }
  | { type: 'REORDER_QUESTIONS'; payload: { fromIndex: number; toIndex: number } };

const initialState: QuestionState = {
  questions: [],
  activeTab: 'question-list',
  draft: null,
  editingQuestionId: null,
};

// Lấy id dạng string để reducer không phụ thuộc kiểu dữ liệu backend trả về.
const normalizeQuestionId = (question: QuestionDraft | null | undefined) => (
  String(question?.id || '').trim()
);

// Lưu câu hỏi vào danh sách hiện tại, cập nhật nếu đã tồn tại hoặc thêm mới nếu chưa có.
const saveQuestion = (questions: QuestionDraft[], payload: QuestionDraft) => {
  const normalizedPayloadId = normalizeQuestionId(payload);
  const existingIndex = questions.findIndex((question) => normalizeQuestionId(question) === normalizedPayloadId);

  if (existingIndex < 0) {
    return [...questions, payload];
  }

  const updatedQuestions = [...questions];
  updatedQuestions[existingIndex] = payload;
  return updatedQuestions;
};

// Di chuyển phần tử trong mảng theo index, giữ nguyên danh sách nếu index không hợp lệ.
const reorderQuestions = (
  questions: QuestionDraft[],
  { fromIndex, toIndex }: { fromIndex: number; toIndex: number }
) => {
  const isInvalidIndex = (
    fromIndex < 0
    || toIndex < 0
    || fromIndex >= questions.length
    || toIndex >= questions.length
  );

  if (isInvalidIndex || fromIndex === toIndex) {
    return questions;
  }

  const reorderedQuestions = [...questions];
  const [removedQuestion] = reorderedQuestions.splice(fromIndex, 1);
  reorderedQuestions.splice(toIndex, 0, removedQuestion);
  return reorderedQuestions;
};

// Reducer tập trung toàn bộ thay đổi state của form/list câu hỏi để tránh cập nhật rời rạc.
const questionReducer = (state: QuestionState, action: QuestionAction): QuestionState => {
  switch (action.type) {
    case 'SET_QUESTIONS':
      return { ...state, questions: Array.isArray(action.payload) ? action.payload : [] };

    case 'SET_ACTIVE_TAB':
      return { ...state, activeTab: action.payload };

    case 'SET_DRAFT':
      return { ...state, draft: action.payload };

    case 'SAVE_QUESTION':
      return {
        ...state,
        questions: saveQuestion(state.questions, action.payload),
        draft: null,
        editingQuestionId: null,
        activeTab: 'question-list',
      };

    case 'DELETE_QUESTION':
      return {
        ...state,
        questions: state.questions.filter((question) => normalizeQuestionId(question) !== action.payload),
      };

    case 'START_EDIT':
      return {
        ...state,
        draft: action.payload,
        editingQuestionId: normalizeQuestionId(action.payload),
        activeTab: 'add-question',
      };

    case 'RESET_DRAFT':
      return {
        ...state,
        draft: null,
        editingQuestionId: null,
      };

    case 'REORDER_QUESTIONS':
      return {
        ...state,
        questions: reorderQuestions(state.questions, action.payload),
      };

    default:
      return state;
  }
};

const useQuestionState = () => {
  const [state, dispatch] = useReducer(questionReducer, initialState);

  // Tạo option rỗng qua helper dùng chung để form và state cùng một shape dữ liệu.
  const createEmptyOption = useCallback(createEmptyQuestionOption, []);

  // Gom helper vào object ổn định để component con không re-render vì reference mới.
  const helpers = useMemo(() => ({
    createEmptyOption,
  }), [createEmptyOption]);

  return {
    state,
    dispatch,
    helpers,
  };
};

export default useQuestionState;
