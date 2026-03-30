import httpStatus from 'http-status';
import { findAdminById } from '../services/authService.js';
import approvalService from '../services/approvalService.js';
import { CHANGE_MODULE, CHANGE_OPERATION } from '../models/ChangeRequest.js';
import {
  listDictionaries,
  getDictionary,
  createDictionary,
  updateDictionary,
  deleteDictionary,
  checkDuplicateTerm,
  generateDictionaryImportTemplate,
  previewDictionaryImportFromSpreadsheet,
  confirmDictionaryImportFromSpreadsheet,
} from '../services/dictionaryService.js';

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

// Xóa mục từ.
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

    const result = await previewDictionaryImportFromSpreadsheet(file.buffer, sheetName);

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
    if (!previewId) {
      const error = new Error('Thiếu mã phiên quét import.');
      error.status = 400;
      throw error;
    }

    const isDictionaryApprovalEnabled = approvalService.shouldQueueOperation(CHANGE_MODULE.DICTIONARY);

    let result = null;
    let message = 'Lưu import từ điển thành công.';

    if (isDictionaryApprovalEnabled) {
      const requester = await buildRequesterInfo(req);
      result = await confirmDictionaryImportFromSpreadsheet(previewId, {
        mode: 'approval_queue',
        persistHandler: async ({ operation, targetId, payload }) => {
          await approvalService.createChangeRequest({
            module: CHANGE_MODULE.DICTIONARY,
            operation: operation === CHANGE_OPERATION.UPDATE ? CHANGE_OPERATION.UPDATE : CHANGE_OPERATION.CREATE,
            targetId: targetId || '',
            payload,
            requester,
          });
        },
      });
      message = 'Đã gửi yêu cầu duyệt cho các thuật ngữ import hợp lệ.';
    } else {
      result = await confirmDictionaryImportFromSpreadsheet(previewId);
    }

    return res.status(httpStatus.OK).json({
      message,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export default {
  listDictionariesController,
  getDictionaryController,
  createDictionaryController,
  updateDictionaryController,
  deleteDictionaryController,
  checkDuplicateDictionaryController,
  downloadDictionaryImportTemplateController,
  importDictionariesFromSpreadsheetController,
  confirmImportDictionariesFromSpreadsheetController,
};
