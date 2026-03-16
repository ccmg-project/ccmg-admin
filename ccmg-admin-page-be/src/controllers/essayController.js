// Controller quản lý câu hỏi tự luận
import httpStatus from 'http-status';
import {
  createEssayQuestion,
  updateEssayQuestion,
  listEssayQuestions,
  getEssayQuestionById,
  deleteEssayQuestion,
} from '../services/essayService.js';
import examService from '../services/examService.js';
import { queryEssaySchema } from '../validators/essayValidator.js';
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

// Tạo câu hỏi tự luận mới
export const createEssay = async (req, res, next) => {
  try {
    const payload = req.validatedBody;
    const editorInfo = await buildEditorInfo(req);
    const essay = await createEssayQuestion(payload, editorInfo);
    res.status(httpStatus.CREATED).json({
      message: 'Tạo câu hỏi tự luận thành công',
      data: essay,
    });
  } catch (error) {
    next(error);
  }
};

// Cập nhật câu hỏi tự luận
export const updateEssay = async (req, res, next) => {
  try {
    const { id } = req.params;
    const payload = req.validatedBody;
    const editorInfo = await buildEditorInfo(req);
    const essay = await updateEssayQuestion(id, payload, editorInfo);
    res.status(httpStatus.OK).json({
      message: 'Cập nhật câu hỏi tự luận thành công',
      data: essay,
    });
  } catch (error) {
    next(error);
  }
};

// Lấy danh sách câu hỏi tự luận
export const listEssays = async (req, res, next) => {
  try {
    const filters = await queryEssaySchema.validateAsync(req.query, {
      abortEarly: false,
      stripUnknown: true,
    });

    const essays = await listEssayQuestions(filters);
    res.json({ data: essays });
  } catch (error) {
    // Xử lý lỗi validation query params
    if (error.isJoi) {
      return next({
        status: 400,
        message: 'Tham số truy vấn không hợp lệ.',
        details: error.details?.map((detail) => ({
          message: detail.message,
          path: detail.path.join('.'),
        })),
      });
    }

    next(error);
  }
};

// Lấy chi tiết câu hỏi tự luận
export const getEssayById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const essay = await getEssayQuestionById(id);
    res.json({ data: essay });
  } catch (error) {
    next(error);
  }
};

// Xóa câu hỏi tự luận
export const deleteEssay = async (req, res, next) => {
  try {
    const { id } = req.params;
    await deleteEssayQuestion(id);
    res.json({ message: 'Đã xóa câu hỏi tự luận thành công.' });
  } catch (error) {
    next(error);
  }
};

// Kiểm tra câu hỏi tự luận có đang được sử dụng không
export const checkUsage = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { category } = req.query;

    if (!category) {
      return res.json({ data: { isUsed: false } });
    }

    const result = await examService.isQuestionUsed(category, id, 'essay');
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
};

export default {
  createEssay,
  updateEssay,
  listEssays,
  getEssayById,
  deleteEssay,
  checkUsage,
};
