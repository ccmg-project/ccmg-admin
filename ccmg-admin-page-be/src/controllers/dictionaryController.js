import httpStatus from 'http-status';
import { findAdminById } from '../services/auth/authService.js';
import approvalService from '../services/approval/approvalService.js';
import approvalBatchService from '../services/approval/approvalBatchService.js';
import { CHANGE_BATCH_TYPE, CHANGE_MODULE, CHANGE_OPERATION } from '../models/ChangeRequest.js';
import {
  listDictionaries,
  getDictionary,
  createDictionary,
  updateDictionary,
  bulkUpdateDictionaryAutoAnnotate,
  startDictionaryBulkAutoAnnotateJob,
  getDictionaryBulkAutoAnnotateJobStatus,
  deleteDictionary,
  checkDuplicateTerm,
  generateDictionaryImportTemplate,
  previewDictionaryImportFromSpreadsheet,
  getDictionaryImportPreviewInfo,
  getActiveDictionaryImportConfirmJobByPreviewId,
  startDictionaryImportConfirmJob,
  getDictionaryImportConfirmJobStatus,
  confirmDictionaryImportFromSpreadsheet,
} from '../services/dictionary/dictionaryService.js';

const BULK_AUTO_ANNOTATE_ACTION = 'bulk_auto_annotate';
const BULK_AUTO_ANNOTATE_TARGET_ID = 'BULK_AUTO_ANNOTATE';

const normalizeDictionaryIdList = (dictionaryIds = []) => (
  Array.from(new Set(
    (Array.isArray(dictionaryIds) ? dictionaryIds : [])
      .map((item) => (typeof item === 'string' || typeof item === 'number' ? item.toString().trim() : ''))
      .filter(Boolean)
  ))
);

// Parse cờ boolean linh hoạt từ body/query (true/false, 1/0, yes/no).
const parseBooleanFlag = (value, defaultValue = false) => {
  if (value === undefined || value === null || value === '') return defaultValue;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const normalizedValue = value.trim().toLowerCase();
    if (['1', 'true', 'yes', 'y', 'on'].includes(normalizedValue)) return true;
    if (['0', 'false', 'no', 'n', 'off'].includes(normalizedValue)) return false;
  }
  return defaultValue;
};

// Lấy thông tin người tạo yêu cầu duyệt.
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

// Lấy danh sách từ điển (hỗ trợ tìm kiếm theo thuật ngữ/định nghĩa).
export const listDictionariesController = async (req, res, next) => {
  try {
    const { search = '' } = req.query;
    const dictionaries = await listDictionaries(search);

    res.json({ data: dictionaries });
  } catch (error) {
    next(error);
  }
};

// Lấy chi tiết một mục từ.
export const getDictionaryController = async (req, res, next) => {
  try {
    const dictionary = await getDictionary(req.params.id);
    res.json({ data: dictionary });
  } catch (error) {
    next(error);
  }
};

// Tạo mới mục từ.
export const createDictionaryController = async (req, res, next) => {
  try {
    if (approvalService.shouldQueueOperation(CHANGE_MODULE.DICTIONARY)) {
      const requester = await buildRequesterInfo(req);
      const request = await approvalService.createChangeRequest({
        module: CHANGE_MODULE.DICTIONARY,
        operation: CHANGE_OPERATION.CREATE,
        payload: req.validatedBody,
        requester,
      });

      return res.status(httpStatus.ACCEPTED).json({
        message: 'Đã tạo mục từ trên server test và gửi yêu cầu duyệt đồng bộ production.',
        data: request?.stagingData || null,
        approvalRequest: request,
      });
    }

    const dictionary = await createDictionary(req.validatedBody);
    return res.status(httpStatus.CREATED).json({
      message: 'Tạo từ điển thành công.',
      data: dictionary,
    });
  } catch (error) {
    next(error);
  }
};

// Cập nhật mục từ.
export const updateDictionaryController = async (req, res, next) => {
  try {
    if (approvalService.shouldQueueOperation(CHANGE_MODULE.DICTIONARY)) {
      const requester = await buildRequesterInfo(req);
      const request = await approvalService.createChangeRequest({
        module: CHANGE_MODULE.DICTIONARY,
        operation: CHANGE_OPERATION.UPDATE,
        targetId: req.params.id,
        payload: req.validatedBody,
        requester,
      });

      return res.status(httpStatus.ACCEPTED).json({
        message: 'Đã cập nhật mục từ trên server test và gửi yêu cầu duyệt đồng bộ production.',
        data: request?.stagingData || null,
        approvalRequest: request,
      });
    }

    const dictionary = await updateDictionary(req.params.id, req.validatedBody);
    return res.json({
      message: 'Cập nhật từ điển thành công.',
      data: dictionary,
    });
  } catch (error) {
    next(error);
  }
};

// Bật/tắt tự động chú thích hàng loạt cho nhiều thuật ngữ.
export const bulkAutoAnnotateDictionariesController = async (req, res, next) => {
  try {
    const enabled = Boolean(req.validatedBody?.enabled);
    const shouldRunAsync = parseBooleanFlag(req.validatedBody?.async, true);
    const dictionaryIds = normalizeDictionaryIdList(req.validatedBody?.dictionaryIds);
    if (!dictionaryIds.length) {
      const error = new Error('Danh sách thuật ngữ cần cập nhật đang trống.');
      error.status = 400;
      throw error;
    }

    // Dùng chung nhánh xử lý để tái sử dụng cho cả luồng đồng bộ và luồng chạy nền.
    const executeBulkAutoAnnotate = async ({ reportProgress = null } = {}) => {
      if (approvalService.shouldQueueOperation(CHANGE_MODULE.DICTIONARY)) {
        const requester = await buildRequesterInfo(req);
        const request = await approvalService.createChangeRequest({
          module: CHANGE_MODULE.DICTIONARY,
          operation: CHANGE_OPERATION.UPDATE,
          targetId: BULK_AUTO_ANNOTATE_TARGET_ID,
          payload: {
            action: BULK_AUTO_ANNOTATE_ACTION,
            enabled,
            dictionaryIds,
            totalTargets: dictionaryIds.length,
          },
          requester,
        });

        return {
          message: enabled
            ? 'Đã bật tự động chú thích hàng loạt trên server test và gửi yêu cầu duyệt production.'
            : 'Đã tắt tự động chú thích hàng loạt trên server test và gửi yêu cầu duyệt production.',
          data: request?.stagingData || null,
          approvalRequest: request,
        };
      }

      const result = await bulkUpdateDictionaryAutoAnnotate({
        dictionaryIds,
        enabled,
        onProgress: reportProgress,
      });
      return {
        message: enabled
          ? 'Đã bật tự động chú thích hàng loạt thành công.'
          : 'Đã tắt tự động chú thích hàng loạt thành công.',
        data: result,
      };
    };

    if (shouldRunAsync) {
      const job = await startDictionaryBulkAutoAnnotateJob({
        dictionaryIds,
        enabled,
        execute: executeBulkAutoAnnotate,
      });

      return res.status(httpStatus.ACCEPTED).json({
        message: 'Đã nhận yêu cầu cập nhật chú thích hàng loạt. Hệ thống đang xử lý nền.',
        data: {
          mode: 'async',
          ...job,
        },
      });
    }

    const result = await executeBulkAutoAnnotate();
    const responseStatus = result?.approvalRequest?.requestId ? httpStatus.ACCEPTED : httpStatus.OK;
    return res.status(responseStatus).json(result);
  } catch (error) {
    next(error);
  }
};

// Trả về trạng thái job bật/tắt chú thích hàng loạt để frontend polling.
export const getBulkAutoAnnotateDictionaryJobStatusController = async (req, res, next) => {
  try {
    const data = getDictionaryBulkAutoAnnotateJobStatus(req.params.jobId);
    return res.status(httpStatus.OK).json({
      message: 'Lấy trạng thái job bật/tắt chú thích hàng loạt thành công.',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

export const deleteDictionaryController = async (req, res, next) => {
  try {
    if (approvalService.shouldQueueOperation(CHANGE_MODULE.DICTIONARY)) {
      const requester = await buildRequesterInfo(req);
      const request = await approvalService.createChangeRequest({
        module: CHANGE_MODULE.DICTIONARY,
        operation: CHANGE_OPERATION.DELETE,
        targetId: req.params.id,
        requester,
      });

      return res.status(httpStatus.ACCEPTED).json({
        message: 'Đã xóa mục từ trên server test, gỡ chú thích liên quan trong questions/essays và gửi yêu cầu duyệt đồng bộ production.',
        data: {
          id: request?.staging?.testTargetId || req.params.id,
          linkedAnnotationCleanup: request?.stagingData?.linkedAnnotationCleanup || null,
        },
        approvalRequest: request,
      });
    }

    await deleteDictionary(req.params.id);
    return res.status(httpStatus.NO_CONTENT).send();
  } catch (error) {
    next(error);
  }
};

// Kiểm tra thuật ngữ trùng.
export const checkDuplicateDictionaryController = async (req, res, next) => {
  try {
    const { term, excludeId } = req.query;
    if (!term) {
      return res.status(httpStatus.BAD_REQUEST).json({ message: 'Thiếu tham số term.' });
    }

    const exists = await checkDuplicateTerm(term, excludeId);
    return res.json({ exists });
  } catch (error) {
    next(error);
  }
};

// Tải file Excel mẫu import từ điển.
export const downloadDictionaryImportTemplateController = async (req, res, next) => {
  try {
    const { fileName, buffer } = generateDictionaryImportTemplate();

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    return res.status(httpStatus.OK).send(buffer);
  } catch (error) {
    next(error);
  }
};

// Quét file import từ điển.
export const importDictionariesFromSpreadsheetController = async (req, res, next) => {
  try {
    const file = req.file;
    const sheetName = typeof req.body?.sheetName === 'string' ? req.body.sheetName.trim() : '';

    if (!file) {
      const error = new Error('Vui lòng chọn file để import.');
      error.status = 400;
      throw error;
    }

    const result = await previewDictionaryImportFromSpreadsheet(file.buffer, sheetName, {
      sourceFileName: file.originalname || '',
    });

    return res.status(httpStatus.OK).json({
      message: 'Quét file import từ điển thành công.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

// Xác nhận lưu dữ liệu từ phiên quét import từ điển.
export const confirmImportDictionariesFromSpreadsheetController = async (req, res, next) => {
  try {
    const previewId = typeof req.body?.previewId === 'string' ? req.body.previewId.trim() : '';
    const shouldRunAsync = parseBooleanFlag(req.body?.async, false);
    if (!previewId) {
      const error = new Error('Thiếu mã phiên quét import.');
      error.status = 400;
      throw error;
    }

    if (shouldRunAsync) {
      const existingJob = getActiveDictionaryImportConfirmJobByPreviewId(previewId);
      if (existingJob) {
        return res.status(httpStatus.ACCEPTED).json({
          message: 'Đã nhận yêu cầu xác nhận import. Hệ thống đang xử lý nền.',
          data: {
            mode: 'async',
            ...existingJob,
          },
        });
      }
    }

    const isDictionaryApprovalEnabled = approvalService.shouldQueueOperation(CHANGE_MODULE.DICTIONARY);

    let confirmOptions = null;
    let message = 'Lưu import từ điển thành công.';
    let batch = null;

    const attachBatchSummary = async (confirmResult) => {
      if (!batch?.batchId) return confirmResult;

      const updatedBatch = await approvalBatchService.setImportBatchSummary(batch.batchId, {
        total: confirmResult?.summary?.total || 0,
        createCount: confirmResult?.summary?.created || 0,
        updateCount: confirmResult?.summary?.updated || 0,
        warningCount: confirmResult?.summary?.warnings || 0,
        errorCount: confirmResult?.summary?.errors || 0,
        skippedCount: confirmResult?.summary?.skipped || 0,
      });

      return {
        ...(confirmResult || {}),
        batch: updatedBatch,
      };
    };

    if (isDictionaryApprovalEnabled) {
      const requester = await buildRequesterInfo(req);
      // Dừng sớm để tránh trường hợp từng dòng import đều lỗi do thiếu thông tin người gửi duyệt.
      if (!requester?.id || !requester?.username) {
        const error = new Error('Không xác định được người gửi yêu cầu duyệt. Vui lòng đăng nhập lại.');
        error.status = 401;
        throw error;
      }
      const previewInfo = await getDictionaryImportPreviewInfo(previewId);
      batch = await approvalBatchService.createImportDictionaryBatch({
        module: CHANGE_MODULE.DICTIONARY,
        fileName: previewInfo.sourceFileName,
        sheetName: previewInfo.selectedSheet,
        createdBy: requester,
        summary: previewInfo.summary,
      });

      confirmOptions = {
        mode: 'approval_queue',
        // Lưu thông tin lô + STT để màn hình duyệt theo lô hiển thị đúng thứ tự file import.
        persistHandler: async ({ operation, targetId, payload, rowIndex, stt }) => {
          await approvalService.createChangeRequest({
            module: CHANGE_MODULE.DICTIONARY,
            operation: operation === CHANGE_OPERATION.UPDATE ? CHANGE_OPERATION.UPDATE : CHANGE_OPERATION.CREATE,
            targetId: targetId || '',
            payload,
            requester,
            batchId: batch.batchId,
            batchType: CHANGE_BATCH_TYPE.IMPORT_DICTIONARY,
            batchOrder: Number.isInteger(rowIndex) ? rowIndex : 0,
            batchStt: stt || '',
          });
        },
        onCompleted: attachBatchSummary,
      };

      message = 'Đã gửi yêu cầu duyệt cho các thuật ngữ import hợp lệ.';
    } else {
      confirmOptions = {};
    }

    if (shouldRunAsync) {
      const job = await startDictionaryImportConfirmJob(previewId, confirmOptions);
      return res.status(httpStatus.ACCEPTED).json({
        message: 'Đã nhận yêu cầu xác nhận import. Hệ thống đang xử lý nền.',
        data: {
          mode: 'async',
          ...job,
        },
      });
    }

    let result = await confirmDictionaryImportFromSpreadsheet(previewId, confirmOptions);
    if (typeof confirmOptions?.onCompleted === 'function') {
      result = await confirmOptions.onCompleted(result);
    }

    return res.status(httpStatus.OK).json({
      message,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

// Trả về trạng thái job xác nhận import từ điển để frontend polling.
export const getImportDictionariesConfirmJobStatusController = async (req, res, next) => {
  try {
    const data = getDictionaryImportConfirmJobStatus(req.params.jobId);
    return res.status(httpStatus.OK).json({
      message: 'Lấy trạng thái xác nhận import từ điển thành công.',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

export default {
  listDictionariesController,
  getDictionaryController,
  createDictionaryController,
  updateDictionaryController,
  bulkAutoAnnotateDictionariesController,
  getBulkAutoAnnotateDictionaryJobStatusController,
  deleteDictionaryController,
  checkDuplicateDictionaryController,
  downloadDictionaryImportTemplateController,
  importDictionariesFromSpreadsheetController,
  confirmImportDictionariesFromSpreadsheetController,
  getImportDictionariesConfirmJobStatusController,
};

