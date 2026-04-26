// Controller quản lý câu hỏi trắc nghiệm
import httpStatus from 'http-status';
import questionService from '../services/question/questionService.js';
import examService from '../services/exam/examService.js';
import { findAdminById } from '../services/auth/authService.js';
import approvalService from '../services/approval/approvalService.js';
import approvalBatchService from '../services/approval/approvalBatchService.js';
import { CHANGE_BATCH_TYPE, CHANGE_MODULE, CHANGE_OPERATION } from '../models/ChangeRequest.js';

const BULK_TOPIC_UPDATE_ACTION = 'bulk_update_topic_number';
const BULK_TOPIC_UPDATE_TARGET_ID = 'BULK_TOPIC_UPDATE';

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

// Tạo thông tin người tạo yêu cầu duyệt
const buildRequesterInfo = async (req) => {
  const editorInfo = await buildEditorInfo(req);
  if (!editorInfo) return null;

  return {
    ...editorInfo,
    roles: Array.isArray(req.user?.roles) ? req.user.roles : [],
  };
};

// Parse cờ boolean linh hoạt từ body/query (true/false, 1/0, yes/no).
const parseBooleanFlag = (value, defaultValue = false) => {
  if (value === undefined || value === null || value === '') return defaultValue;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['1', 'true', 'yes', 'y', 'on'].includes(normalized)) return true;
    if (['0', 'false', 'no', 'n', 'off'].includes(normalized)) return false;
  }
  return defaultValue;
};

// Tạo câu hỏi trắc nghiệm mới
export const createMultipleChoiceQuestion = async (req, res, next) => {
  try {
    const { category } = req.params;
    const payload = req.validatedBody;

    if (approvalService.shouldQueueOperation(CHANGE_MODULE.QUESTION)) {
      // Chuẩn hóa dữ liệu giống luồng lưu trực tiếp để request duyệt luôn mang payload hợp lệ.
      const normalizedPayload = await questionService.prepareMultipleChoicePayloadForChangeRequest(payload, {
        category,
      });
      const requester = await buildRequesterInfo(req);
      const request = await approvalService.createChangeRequest({
        module: CHANGE_MODULE.QUESTION,
        operation: CHANGE_OPERATION.CREATE,
        category,
        payload: normalizedPayload,
        requester,
      });

      return res.status(httpStatus.ACCEPTED).json({
        message: 'Đã gửi yêu cầu tạo câu hỏi, chờ admin duyệt.',
        data: request,
      });
    }

    const editorInfo = await buildEditorInfo(req);
    const question = await questionService.createMultipleChoiceQuestion(category, payload, editorInfo);
    return res.status(httpStatus.CREATED).json({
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

    if (approvalService.shouldQueueOperation(CHANGE_MODULE.QUESTION)) {
      // Chuẩn hóa dữ liệu giống luồng lưu trực tiếp để request duyệt luôn mang payload hợp lệ.
      const normalizedPayload = await questionService.prepareMultipleChoicePayloadForChangeRequest(payload, {
        category,
      });
      const requester = await buildRequesterInfo(req);
      const request = await approvalService.createChangeRequest({
        module: CHANGE_MODULE.QUESTION,
        operation: CHANGE_OPERATION.UPDATE,
        category,
        targetId: questionId,
        payload: normalizedPayload,
        requester,
      });

      return res.status(httpStatus.ACCEPTED).json({
        message: 'Đã gửi yêu cầu cập nhật câu hỏi, chờ admin duyệt.',
        data: request,
      });
    }

    const editorInfo = await buildEditorInfo(req);
    const question = await questionService.updateMultipleChoiceQuestion(category, questionId, payload, editorInfo);
    return res.status(httpStatus.OK).json({
      message: 'Cập nhật câu hỏi thành công',
      data: question,
    });
  } catch (error) {
    next(error);
  }
};

// Cập nhật nhanh chuyên đề cho nhiều câu hỏi trắc nghiệm.
export const bulkUpdateMultipleChoiceTopicNumber = async (req, res, next) => {
  try {
    const { questionIds, topicNumber } = req.validatedBody;

    if (approvalService.shouldQueueOperation(CHANGE_MODULE.QUESTION)) {
      const requester = await buildRequesterInfo(req);
      const result = await questionService.bulkUpdateMultipleChoiceTopicNumber({
        questionIds,
        topicNumber,
        mode: 'approval_queue',
        queueBulkUpdateRequest: ({ updates, topicNumber: normalizedTopicNumber }) => approvalService.createChangeRequest({
          module: CHANGE_MODULE.QUESTION,
          operation: CHANGE_OPERATION.UPDATE,
          targetId: BULK_TOPIC_UPDATE_TARGET_ID,
          payload: {
            action: BULK_TOPIC_UPDATE_ACTION,
            topicNumber: normalizedTopicNumber,
            totalTargets: Array.isArray(updates) ? updates.length : 0,
            updates: Array.isArray(updates) ? updates : [],
          },
          requester,
        }),
      });

      return res.status(httpStatus.OK).json({
        message: 'Đã gửi yêu cầu duyệt nhóm cập nhật chuyên đề cho các câu hỏi hợp lệ.',
        data: result,
      });
    }

    const editorInfo = await buildEditorInfo(req);
    const result = await questionService.bulkUpdateMultipleChoiceTopicNumber({
      questionIds,
      topicNumber,
      mode: 'direct',
      editorInfo,
    });

    return res.status(httpStatus.OK).json({
      message: 'Đã xử lý cập nhật chuyên đề hàng loạt.',
      data: result,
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

    if (approvalService.shouldQueueOperation(CHANGE_MODULE.QUESTION)) {
      const requester = await buildRequesterInfo(req);
      const request = await approvalService.createChangeRequest({
        module: CHANGE_MODULE.QUESTION,
        operation: CHANGE_OPERATION.DELETE,
        category,
        targetId: questionId,
        requester,
      });

      return res.status(httpStatus.ACCEPTED).json({
        message: 'Đã gửi yêu cầu xóa câu hỏi, chờ admin duyệt.',
        data: request,
      });
    }

    await questionService.deleteQuestion(category, questionId);
    return res.status(httpStatus.NO_CONTENT).send();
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

// Tải file Excel export toàn bộ ngân hàng câu hỏi
export const downloadMultipleChoiceExportWorkbook = async (req, res, next) => {
  try {
    const { fileName, buffer } = await questionService.generateMultipleChoiceExportWorkbook();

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
    const isQuestionApprovalEnabled = approvalService.shouldQueueOperation(CHANGE_MODULE.QUESTION);

    if (!file) {
      const error = new Error('Vui lòng chọn file để import.');
      error.status = 400;
      throw error;
    }

    const result = await questionService.previewMultipleChoiceImportFromSpreadsheet(
      category,
      file.buffer,
      sheetName,
      {
        // Khi bật duyệt, preview cần quét trùng theo DB test/staging để khớp lúc xác nhận lưu.
        useApprovalData: isQuestionApprovalEnabled,
        sourceFileName: file.originalname || '',
      }
    );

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
    const { previewId, async: asyncFlag } = req.body || {};
    const shouldRunAsync = parseBooleanFlag(asyncFlag, false);
    const isQuestionApprovalEnabled = approvalService.shouldQueueOperation(CHANGE_MODULE.QUESTION);

    let confirmOptions = null;
    let batch = null;
    let message = 'Lưu câu hỏi import thành công.';

    const attachBatchSummary = async (result) => {
      if (!batch?.batchId) return result;

      const updatedBatch = await approvalBatchService.setImportBatchSummary(batch.batchId, {
        total: result?.summary?.total || 0,
        createCount: result?.summary?.created || 0,
        updateCount: result?.summary?.updated || 0,
        warningCount: result?.summary?.warnings || 0,
        errorCount: result?.summary?.errors || 0,
        skippedCount: result?.summary?.skipped || 0,
      });

      return {
        ...(result || {}),
        batch: updatedBatch,
      };
    };

    if (isQuestionApprovalEnabled) {
      const requester = await buildRequesterInfo(req);
      const previewInfo = await questionService.getMultipleChoiceImportPreviewInfo(category, previewId);
      batch = await approvalBatchService.createImportQuestionBatch({
        module: CHANGE_MODULE.QUESTION,
        category,
        fileName: previewInfo.sourceFileName,
        sheetName: previewInfo.selectedSheet,
        createdBy: requester,
        summary: previewInfo.summary,
      });

      confirmOptions = {
        mode: 'approval_queue',
        batch,
        // Lưu cả STT gốc của file import để màn chi tiết lô hiển thị đúng theo file nguồn.
        persistHandler: async ({ operation, targetId, payload, rowIndex, stt }) => {
          await approvalService.createChangeRequest({
            module: CHANGE_MODULE.QUESTION,
            operation: operation === CHANGE_OPERATION.UPDATE ? CHANGE_OPERATION.UPDATE : CHANGE_OPERATION.CREATE,
            category,
            targetId: targetId || '',
            payload,
            requester,
            batchId: batch.batchId,
            batchType: CHANGE_BATCH_TYPE.IMPORT_QUESTION,
            batchOrder: Number.isInteger(rowIndex) ? rowIndex : 0,
            batchStt: stt || '',
            // Import đã có preview quyết định target, confirm không cần check trùng lại lần nữa khi stage UPDATE.
            stageOptions: operation === CHANGE_OPERATION.UPDATE
              ? { question: { skipDuplicateValidation: true } }
              : null,
          });
        },
        onCompleted: attachBatchSummary,
      };
      message = 'Đã gửi yêu cầu duyệt cho các câu hỏi import hợp lệ.';
    } else {
      const editorInfo = await buildEditorInfo(req);
      confirmOptions = {
        editorInfo,
      };
      message = 'Lưu câu hỏi import thành công.';
    }

    if (shouldRunAsync) {
      const job = await questionService.startMultipleChoiceImportConfirmJob(category, previewId, confirmOptions);
      return res.status(httpStatus.ACCEPTED).json({
        message: 'Đã nhận yêu cầu xác nhận import. Hệ thống đang xử lý nền.',
        data: {
          mode: 'async',
          ...job,
        },
      });
    }

    let result = await questionService.confirmMultipleChoiceImportFromSpreadsheet(
      category,
      previewId,
      confirmOptions
    );
    if (typeof confirmOptions?.onCompleted === 'function') {
      result = await confirmOptions.onCompleted(result);
    }

    res.status(httpStatus.OK).json({
      message,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

// Lấy trạng thái job xác nhận import để frontend polling.
export const getImportMultipleChoiceConfirmJobStatus = async (req, res, next) => {
  try {
    const { category, jobId } = req.params;
    const data = await questionService.getMultipleChoiceImportConfirmJobStatus(category, jobId);
    res.status(httpStatus.OK).json({
      message: 'Lấy trạng thái xác nhận import thành công.',
      data,
    });
  } catch (error) {
    next(error);
  }
};

export default {
  createMultipleChoiceQuestion,
  updateMultipleChoiceQuestion,
  bulkUpdateMultipleChoiceTopicNumber,
  listQuestions,
  getQuestionById,
  deleteQuestion,
  checkQuestionsExistence,
  downloadMultipleChoiceImportTemplate,
  downloadMultipleChoiceExportWorkbook,
  importMultipleChoiceQuestions,
  confirmImportMultipleChoiceQuestions,
  getImportMultipleChoiceConfirmJobStatus,
  checkUsage,
};

