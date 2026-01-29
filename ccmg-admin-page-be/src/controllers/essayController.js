// Controller quản lý câu hỏi tự luận
import httpStatus from 'http-status';
import {
  createEssayQuestion,
  listEssayQuestions,
  deleteEssayQuestion,
} from '../services/essayService.js';
import { queryEssaySchema } from '../validators/essayValidator.js';

// Tạo câu hỏi tự luận mới
export const createEssay = async (req, res, next) => {
  try {
    const payload = req.validatedBody;
    const essay = await createEssayQuestion(payload);
    res.status(httpStatus.CREATED).json({
      message: 'Tạo câu hỏi tự luận thành công',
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

export default {
  createEssay,
  listEssays,
  deleteEssay,
};
