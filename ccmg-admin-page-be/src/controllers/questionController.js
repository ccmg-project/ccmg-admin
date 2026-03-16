// Controller quản lý câu hỏi trắc nghiệm
import httpStatus from 'http-status';
import questionService from '../services/questionService.js';
import examService from '../services/examService.js';
import { findAdminById } from '../services/authService.js';

// Lấy thông tin người chỉnh sửa để lưu vào câu hỏi
const buildEditorInfo = async (req) => {
  const userId = req.user?.id;
  if (!userId) return null;

  const admin = await findAdminById(userId);
  const username = admin?.username || req.user?.username || '';
  const displayName = admin?.displayName || username;

  return {
    id: userId,
    username,
    displayName,
  };
};

// Tạo câu hỏi trắc nghiệm mới
export const createMultipleChoiceQuestion = async (req, res, next) => {
  try {
    const { category } = req.params;
    const payload = req.validatedBody;
    const editorInfo = await buildEditorInfo(req);
    const question = await questionService.createMultipleChoiceQuestion(category, payload, editorInfo);
    res.status(httpStatus.CREATED).json({
      message: 'Tạo câu hỏi thành công',
      data: question,
    });
  } catch (error) {
    next(error);
  }
};

// Cập nhật câu hỏi trắc nghiệm
export const updateMultipleChoiceQuestion = async (req, res, next) => {
  try {
    const { category, questionId } = req.params;
    const payload = req.validatedBody;
    const editorInfo = await buildEditorInfo(req);
    const question = await questionService.updateMultipleChoiceQuestion(category, questionId, payload, editorInfo);
    res.status(httpStatus.OK).json({
      message: 'Cập nhật câu hỏi thành công',
      data: question,
    });
  } catch (error) {
    next(error);
  }
};

// Lấy danh sách câu hỏi
export const listQuestions = async (req, res, next) => {
  try {
    const { category } = req.params;
    const questions = await questionService.listQuestions(category);
    res.json({
      data: questions,
    });
  } catch (error) {
    next(error);
  }
};

// Lấy chi tiết câu hỏi
export const getQuestionById = async (req, res, next) => {
  try {
    const { category, questionId } = req.params;
    const question = await questionService.getQuestionById(category, questionId);
    res.json({ data: question });
  } catch (error) {
    next(error);
  }
};

// Xóa câu hỏi
export const deleteQuestion = async (req, res, next) => {
  try {
    const { category, questionId } = req.params;
    await questionService.deleteQuestion(category, questionId);
    res.status(httpStatus.NO_CONTENT).send();
  } catch (error) {
    next(error);
  }
};

// Kiểm tra câu hỏi có đang được sử dụng trong bộ đề nào không
export const checkUsage = async (req, res, next) => {
  try {
    const { category, questionId } = req.params;
    const result = await examService.isQuestionUsed(category, questionId, 'multiple-choice');
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
};

// Kiểm tra danh sách câu hỏi (Batch Check)
export const checkQuestionsExistence = async (req, res, next) => {
  try {
    const { category } = req.params;
    const { contents } = req.body;

    if (!Array.isArray(contents)) {
      res.status(400).json({ message: 'Danh sách contents phải là array' });
      return;
    }

    const result = await questionService.checkBatchExistence(category, contents);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export default {
  createMultipleChoiceQuestion,
  updateMultipleChoiceQuestion,
  listQuestions,
  getQuestionById,
  deleteQuestion,
  checkQuestionsExistence,
  checkUsage,
};
