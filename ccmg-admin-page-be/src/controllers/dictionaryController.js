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
} from '../services/dictionaryService.js';

// Lấy thông tin người tạo yêu cầu duyệt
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

// Lấy danh sách từ điển (hỗ trợ tìm kiếm theo thuật ngữ/định nghĩa)
export const listDictionariesController = async (req, res, next) => {
  try {
    const { search = '' } = req.query;
    const dictionaries = await listDictionaries(search);

    res.json({ data: dictionaries });
  } catch (error) {
    next(error);
  }
};

// Lấy chi tiết một từ điển
export const getDictionaryController = async (req, res, next) => {
  try {
    const dictionary = await getDictionary(req.params.id);
    res.json({ data: dictionary });
  } catch (error) {
    next(error);
  }
};

// Tạo mới từ điển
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
    res.status(httpStatus.CREATED).json({
      message: 'Tạo từ điển thành công.',
      data: dictionary,
    });
  } catch (error) {
    next(error);
  }
};

// Cập nhật từ điển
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
    res.json({
      message: 'Cập nhật từ điển thành công.',
      data: dictionary,
    });
  } catch (error) {
    next(error);
  }
};

// Xóa từ điển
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
        message: 'Đã xóa mục từ trên server test và gửi yêu cầu duyệt đồng bộ production.',
        data: { id: request?.staging?.testTargetId || req.params.id },
        approvalRequest: request,
      });
    }

    await deleteDictionary(req.params.id);
    res.status(httpStatus.NO_CONTENT).send();
  } catch (error) {
    next(error);
  }
};

// Kiểm tra thuật ngữ trùng
export const checkDuplicateDictionaryController = async (req, res, next) => {
  try {
    const { term, excludeId } = req.query;
    if (!term) {
      return res.status(httpStatus.BAD_REQUEST).json({ message: 'Thiếu tham số term.' });
    }

    const exists = await checkDuplicateTerm(term, excludeId);
    res.json({ exists });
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
};
