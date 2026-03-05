// Controller quản lý câu hỏi trắc nghiệm
import httpStatus from 'http-status';
import questionService from '../services/questionService.js';
import examService from '../services/examService.js';

// Tạo câu hỏi trắc nghiệm mới
export const createMultipleChoiceQuestion = async (req, res, next) => {
  try {
    const { courseId } = req.params;
    const payload = req.validatedBody;
    const question = await questionService.createMultipleChoiceQuestion(courseId, payload);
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
    const { courseId, questionId } = req.params;
    const payload = req.validatedBody;
    const question = await questionService.updateMultipleChoiceQuestion(courseId, questionId, payload);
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
    const { courseId } = req.params;
    const questions = await questionService.listQuestions(courseId);
    res.json({
      data: questions,
    });
  } catch (error) {
    next(error);
  }
};

// Xóa câu hỏi
export const deleteQuestion = async (req, res, next) => {
  try {
    const { courseId, questionId } = req.params;
    await questionService.deleteQuestion(courseId, questionId);
    res.status(httpStatus.NO_CONTENT).send();
  } catch (error) {
    next(error);
  }
};

// Kiểm tra câu hỏi có đang được sử dụng trong bộ đề nào không
export const checkUsage = async (req, res, next) => {
  try {
    const { courseId, questionId } = req.params;
    const result = await examService.isQuestionUsed(courseId, questionId, 'multiple-choice');
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
};

// Kiểm tra danh sách câu hỏi (Batch Check)
export const checkQuestionsExistence = async (req, res, next) => {
  try {
    const { courseId } = req.params;
    const { contents } = req.body;

    if (!Array.isArray(contents)) {
      res.status(400).json({ message: 'Danh sách contents phải là array' });
      return;
    }

    const result = await questionService.checkBatchExistence(courseId, contents);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export default {
  createMultipleChoiceQuestion,
  updateMultipleChoiceQuestion,
  listQuestions,
  deleteQuestion,
  checkQuestionsExistence,
  checkUsage,
};
