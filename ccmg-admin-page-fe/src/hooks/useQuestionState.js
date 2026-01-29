// Hook quản lý state cho danh sách câu hỏi
import { useReducer, useCallback, useMemo } from 'react';

const initialState = {
  questions: [],
  activeTab: 'question-list',
  draft: null,
  editingQuestionId: null,
};

// Reducer xử lý các action
const questionReducer = (state, action) => {
  switch (action.type) {
    case 'SET_QUESTIONS':
      return { ...state, questions: action.payload };

    case 'SET_ACTIVE_TAB':
      return { ...state, activeTab: action.payload };

    case 'SET_DRAFT':
      return { ...state, draft: action.payload };

    // Lưu câu hỏi - cập nhật nếu đã tồn tại, thêm mới nếu chưa
    case 'SAVE_QUESTION':
      const existingIndex = state.questions.findIndex(q => q.id === action.payload.id);
      if (existingIndex >= 0) {
        const updated = [...state.questions];
        updated[existingIndex] = action.payload;
        return {
          ...state,
          questions: updated,
          draft: null,
          editingQuestionId: null,
          activeTab: 'question-list',
        };
      }
      return {
        ...state,
        questions: [...state.questions, action.payload],
        draft: null,
        editingQuestionId: null,
        activeTab: 'question-list',
      };

    case 'DELETE_QUESTION':
      return {
        ...state,
        questions: state.questions.filter(q => q.id !== action.payload),
      };

    // Bắt đầu chỉnh sửa câu hỏi
    case 'START_EDIT':
      return {
        ...state,
        draft: action.payload,
        editingQuestionId: action.payload.id,
        activeTab: 'add-question',
      };

    case 'RESET_DRAFT':
      return {
        ...state,
        draft: null,
        editingQuestionId: null,
      };

    // Sắp xếp lại thứ tự câu hỏi
    case 'REORDER_QUESTIONS':
      const { fromIndex, toIndex } = action.payload;
      const reordered = [...state.questions];
      const [removed] = reordered.splice(fromIndex, 1);
      reordered.splice(toIndex, 0, removed);
      return { ...state, questions: reordered };

    default:
      return state;
  }
};

const useQuestionState = () => {
  const [state, dispatch] = useReducer(questionReducer, initialState);

  // Tạo option rỗng cho câu hỏi trắc nghiệm
  const createEmptyOption = useCallback(() => {
    return {
      id: `opt-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      text: '',
      isCorrect: false,
      label: null,
    };
  }, []);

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