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
} from '../services/exam/examService.js';
import { findAdminById } from '../services/auth/authService.js';
import approvalService from '../services/approval/approvalService.js';
import { CHANGE_MODULE, CHANGE_OPERATION } from '../models/ChangeRequest.js';

// Tạo thông tin người gửi request duyệt.
const buildRequesterInfo = async (req) => {
  const userId = req.user?.id;
  if (!userId) return null;

  const admin = await findAdminById(userId);
  const username = admin?.username || req.user?.username || '';
  const displayName = admin?.displayName || username;

  return {
    id: userId,
    username,
    displayName,
    roles: Array.isArray(req.user?.roles) ? req.user.roles : [],
  };
};

// ========== ĐỀ THI TRẮC NGHIỆM ==========

// Tạo bộ đề trắc nghiệm.
export const createCourseExam = async (req, res, next) => {
  try {
    const { category } = req.params;
    const payload = {
      ...req.validatedBody,
      category,
      type: 'multiple-choice',
    };

    if (approvalService.shouldQueueOperation(CHANGE_MODULE.EXAM)) {
      const requester = await buildRequesterInfo(req);
      const request = await approvalService.createChangeRequest({
        module: CHANGE_MODULE.EXAM,
        operation: CHANGE_OPERATION.CREATE,
        category,
        payload,
        requester,
      });

      return res.status(httpStatus.ACCEPTED).json({
        message: 'Đã tạo bộ đề trên server test và gửi request duyệt đồng bộ production.',
        data: request?.stagingData || null,
        approvalRequest: request,
      });
    }

    const exam = await createMultipleChoiceExam(category, payload);

    return res.status(httpStatus.CREATED).json({
      message: 'Tạo bộ đề trắc nghiệm thành công.',
      data: exam,
    });
  } catch (error) {
    next(error);
  }
};

// Lấy chi tiết bộ đề trắc nghiệm.
export const getCourseExamById = async (req, res, next) => {
  try {
    const { category, examId } = req.params;
    const exam = await getExamById(category, examId, 'multiple-choice');
    return res.json({ data: exam });
  } catch (error) {
    next(error);
  }
};

// Lấy danh sách bộ đề trắc nghiệm.
export const listCourseExams = async (req, res, next) => {
  try {
    const { category } = req.params;
    const exams = await listMultipleChoiceExams(category);

    return res.json({ data: exams });
  } catch (error) {
    next(error);
  }
};

// Random câu hỏi trắc nghiệm theo tỷ lệ ưu tiên.
export const randomCourseQuestionsByPriority = async (req, res, next) => {
  try {
    const { category } = req.params;
    const result = await randomMultipleChoiceQuestionsByPriority(category);
    return res.json({ data: result });
  } catch (error) {
    next(error);
  }
};

// Cập nhật bộ đề trắc nghiệm.
export const updateCourseExam = async (req, res, next) => {
  try {
    const { category, examId } = req.params;
    const payload = {
      ...req.validatedBody,
      category,
      type: 'multiple-choice',
    };

    if (approvalService.shouldQueueOperation(CHANGE_MODULE.EXAM)) {
      const requester = await buildRequesterInfo(req);
      const request = await approvalService.createChangeRequest({
        module: CHANGE_MODULE.EXAM,
        operation: CHANGE_OPERATION.UPDATE,
        category,
        targetId: examId,
        payload,
        requester,
      });

      return res.status(httpStatus.ACCEPTED).json({
        message: 'Đã cập nhật bộ đề trên server test và gửi request duyệt đồng bộ production.',
        data: request?.stagingData || null,
        approvalRequest: request,
      });
    }

    const exam = await updateMultipleChoiceExam(category, examId, payload);

    return res.json({
      message: 'Cập nhật bộ đề trắc nghiệm thành công.',
      data: exam,
    });
  } catch (error) {
    next(error);
  }
};

// Xóa bộ đề trắc nghiệm.
export const deleteCourseExam = async (req, res, next) => {
  try {
    const { category, examId } = req.params;

    if (approvalService.shouldQueueOperation(CHANGE_MODULE.EXAM)) {
      const requester = await buildRequesterInfo(req);
      const request = await approvalService.createChangeRequest({
        module: CHANGE_MODULE.EXAM,
        operation: CHANGE_OPERATION.DELETE,
        category,
        targetId: examId,
        payload: { category, type: 'multiple-choice' },
        requester,
      });

      return res.status(httpStatus.ACCEPTED).json({
        message: 'Đã xóa bộ đề trên server test và gửi request duyệt đồng bộ production.',
        data: request?.stagingData || null,
        approvalRequest: request,
      });
    }

    await deleteMultipleChoiceExam(category, examId);

    return res.status(httpStatus.NO_CONTENT).send();
  } catch (error) {
    next(error);
  }
};

// ========== ĐỀ THI TỰ LUẬN ==========

// Tạo bộ đề tự luận.
export const createEssayExamController = async (req, res, next) => {
  try {
    const payload = {
      ...req.validatedBody,
      type: 'essay',
    };

    if (approvalService.shouldQueueOperation(CHANGE_MODULE.EXAM)) {
      const requester = await buildRequesterInfo(req);
      const request = await approvalService.createChangeRequest({
        module: CHANGE_MODULE.EXAM,
        operation: CHANGE_OPERATION.CREATE,
        category: payload.category,
        payload,
        requester,
      });

      return res.status(httpStatus.ACCEPTED).json({
        message: 'Đã tạo bộ đề trên server test và gửi request duyệt đồng bộ production.',
        data: request?.stagingData || null,
        approvalRequest: request,
      });
    }

    const exam = await createEssayExam(payload);

    return res.status(httpStatus.CREATED).json({
      message: 'Tạo bộ đề tự luận thành công.',
      data: exam,
    });
  } catch (error) {
    next(error);
  }
};

// Lấy chi tiết bộ đề tự luận.
export const getEssayExamByIdController = async (req, res, next) => {
  try {
    const { category, examId } = req.params;
    const exam = await getExamById(category, examId, 'essay');
    return res.json({ data: exam });
  } catch (error) {
    next(error);
  }
};

// Lấy danh sách bộ đề tự luận.
export const listEssayExamController = async (req, res, next) => {
  try {
    const { category } = req.query ?? {};
    const exams = await listEssayExams({ category });

    return res.json({ data: exams });
  } catch (error) {
    next(error);
  }
};

// Cập nhật bộ đề tự luận.
export const updateEssayExamController = async (req, res, next) => {
  try {
    const { category, examId } = req.params;
    const payload = {
      ...req.validatedBody,
      category,
      type: 'essay',
    };

    if (approvalService.shouldQueueOperation(CHANGE_MODULE.EXAM)) {
      const requester = await buildRequesterInfo(req);
      const request = await approvalService.createChangeRequest({
        module: CHANGE_MODULE.EXAM,
        operation: CHANGE_OPERATION.UPDATE,
        category,
        targetId: examId,
        payload,
        requester,
      });

      return res.status(httpStatus.ACCEPTED).json({
        message: 'Đã cập nhật bộ đề trên server test và gửi request duyệt đồng bộ production.',
        data: request?.stagingData || null,
        approvalRequest: request,
      });
    }

    const exam = await updateEssayExam(category, examId, payload);

    return res.json({
      message: 'Cập nhật bộ đề tự luận thành công.',
      data: exam,
    });
  } catch (error) {
    next(error);
  }
};

// Xóa bộ đề tự luận.
export const deleteEssayExamController = async (req, res, next) => {
  try {
    const { category, examId } = req.params;

    if (approvalService.shouldQueueOperation(CHANGE_MODULE.EXAM)) {
      const requester = await buildRequesterInfo(req);
      const request = await approvalService.createChangeRequest({
        module: CHANGE_MODULE.EXAM,
        operation: CHANGE_OPERATION.DELETE,
        category,
        targetId: examId,
        payload: { category, type: 'essay' },
        requester,
      });

      return res.status(httpStatus.ACCEPTED).json({
        message: 'Đã xóa bộ đề trên server test và gửi request duyệt đồng bộ production.',
        data: request?.stagingData || null,
        approvalRequest: request,
      });
    }

    await deleteEssayExam(category, examId);

    return res.status(httpStatus.NO_CONTENT).send();
  } catch (error) {
    next(error);
  }
};

// Kiểm tra trùng tên (realtime check).
export const checkDuplicateController = async (req, res, next) => {
  try {
    const { name, contextId, type, excludeId } = req.query;
    if (!name || !contextId) {
      return res.status(httpStatus.BAD_REQUEST).json({ message: 'Missing name or contextId' });
    }

    const exists = await checkDuplicateExamName(name, contextId, type, excludeId);

    return res.json({ exists });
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

