// Controller quản lý bộ đề thi (trắc nghiệm và tự luận)
import httpStatus from 'http-status';
import {
  createMultipleChoiceExam,
  listMultipleChoiceExams,
  updateMultipleChoiceExam,
  deleteMultipleChoiceExam,
  createEssayExam,
  listEssayExams,
  updateEssayExam,
  deleteEssayExam,
  checkDuplicateExamName,
  getExamById,
  randomMultipleChoiceQuestionsByPriority,
} from '../services/examService.js';

// ========== ĐỀ THI TRẮC NGHIỆM ==========

// Tạo bộ đề trắc nghiệm
export const createCourseExam = async (req, res, next) => {
  try {
    const { category } = req.params;
    const payload = req.validatedBody;
    const exam = await createMultipleChoiceExam(category, payload);

    res.status(httpStatus.CREATED).json({
      message: 'Tạo bộ đề trắc nghiệm thành công.',
      data: exam,
    });
  } catch (error) {
    next(error);
  }
};

// Lấy chi tiết bộ đề trắc nghiệm
export const getCourseExamById = async (req, res, next) => {
  try {
    const { category, examId } = req.params;
    const exam = await getExamById(category, examId, 'multiple-choice');
    res.json({ data: exam });
  } catch (error) {
    next(error);
  }
};

// Lấy danh sách bộ đề trắc nghiệm
export const listCourseExams = async (req, res, next) => {
  try {
    const { category } = req.params;
    const exams = await listMultipleChoiceExams(category);

    res.json({ data: exams });
  } catch (error) {
    next(error);
  }
};

// Random câu hỏi trắc nghiệm theo tỷ lệ ưu tiên
export const randomCourseQuestionsByPriority = async (req, res, next) => {
  try {
    const { category } = req.params;
    const result = await randomMultipleChoiceQuestionsByPriority(category);
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
};

// Cập nhật bộ đề trắc nghiệm
export const updateCourseExam = async (req, res, next) => {
  try {
    const { category, examId } = req.params;
    const payload = req.validatedBody;
    const exam = await updateMultipleChoiceExam(category, examId, payload);

    res.json({
      message: 'Cập nhật bộ đề trắc nghiệm thành công.',
      data: exam,
    });
  } catch (error) {
    next(error);
  }
};

// Xóa bộ đề trắc nghiệm
export const deleteCourseExam = async (req, res, next) => {
  try {
    const { category, examId } = req.params;
    await deleteMultipleChoiceExam(category, examId);

    res.status(httpStatus.NO_CONTENT).send();
  } catch (error) {
    next(error);
  }
};

// ========== ĐỀ THI TỰ LUẬN ==========

// Tạo bộ đề tự luận
export const createEssayExamController = async (req, res, next) => {
  try {
    const payload = req.validatedBody;
    const exam = await createEssayExam(payload);

    res.status(httpStatus.CREATED).json({
      message: 'Tạo bộ đề tự luận thành công.',
      data: exam,
    });
  } catch (error) {
    next(error);
  }
};

// Lấy chi tiết bộ đề tự luận
export const getEssayExamByIdController = async (req, res, next) => {
  try {
    const { category, examId } = req.params;
    const exam = await getExamById(category, examId, 'essay');
    res.json({ data: exam });
  } catch (error) {
    next(error);
  }
};

// Lấy danh sách bộ đề tự luận
export const listEssayExamController = async (req, res, next) => {
  try {
    const { category } = req.query ?? {};
    const exams = await listEssayExams({ category });

    res.json({ data: exams });
  } catch (error) {
    next(error);
  }
};

// Cập nhật bộ đề tự luận
export const updateEssayExamController = async (req, res, next) => {
  try {
    const { category, examId } = req.params;
    const payload = {
      ...req.validatedBody,
      category,
    };

    const exam = await updateEssayExam(category, examId, payload);

    res.json({
      message: 'Cập nhật bộ đề tự luận thành công.',
      data: exam,
    });
  } catch (error) {
    next(error);
  }
};

// Xóa bộ đề tự luận
export const deleteEssayExamController = async (req, res, next) => {
  try {
    const { category, examId } = req.params;
    await deleteEssayExam(category, examId);

    res.status(httpStatus.NO_CONTENT).send();
  } catch (error) {
    next(error);
  }
};

// Kiểm tra trùng tên (Realtime check)
export const checkDuplicateController = async (req, res, next) => {
  try {
    const { name, contextId, type, excludeId } = req.query;
    if (!name || !contextId) {
      return res.status(httpStatus.BAD_REQUEST).json({ message: 'Missing name or contextId' });
    }

    const exists = await checkDuplicateExamName(name, contextId, type, excludeId);

    res.json({ exists });
  } catch (error) {
    next(error);
  }
};

export default {
  createCourseExam,
  getCourseExamById,
  listCourseExams,
  randomCourseQuestionsByPriority,
  updateCourseExam,
  deleteCourseExam,
  createEssayExamController,
  getEssayExamByIdController,
  listEssayExamController,
  updateEssayExamController,
  deleteEssayExamController,
  checkDuplicateController,
};
