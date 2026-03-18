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

// Tải file Excel mẫu để import câu hỏi
export const downloadMultipleChoiceImportTemplate = async (req, res, next) => {
  try {
    const { fileName, buffer } = questionService.generateMultipleChoiceImportTemplate();

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.status(httpStatus.OK).send(buffer);
  } catch (error) {
    next(error);
  }
};

// Import câu hỏi trắc nghiệm từ Excel/CSV
export const importMultipleChoiceQuestions = async (req, res, next) => {
  try {
    const { category } = req.params;
    const file = req.file;
    const sheetName = typeof req.body?.sheetName === 'string' ? req.body.sheetName.trim() : '';

    if (!file) {
      const error = new Error('Vui lòng chọn file để import.');
      error.status = 400;
      throw error;
    }

    const result = await questionService.previewMultipleChoiceImportFromSpreadsheet(category, file.buffer, sheetName);

    res.status(httpStatus.OK).json({
      message: 'Quét file import thành công',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

// Xác nhận lưu các câu hỏi hợp lệ từ kết quả quét import
export const confirmImportMultipleChoiceQuestions = async (req, res, next) => {
  try {
    const { category } = req.params;
    const { previewId } = req.body || {};
    const editorInfo = await buildEditorInfo(req);
    const result = await questionService.confirmMultipleChoiceImportFromSpreadsheet(category, previewId, editorInfo);

    res.status(httpStatus.OK).json({
      message: 'Lưu câu hỏi import thành công',
      data: result,
    });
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
  downloadMultipleChoiceImportTemplate,
  importMultipleChoiceQuestions,
  confirmImportMultipleChoiceQuestions,
  checkUsage,
};
