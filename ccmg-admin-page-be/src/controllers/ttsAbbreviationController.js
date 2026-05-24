import httpStatus from 'http-status';
import ttsAbbreviationService from '../services/question/voice/ttsAbbreviationService.js';

const parseBooleanFlag = (value, defaultValue = true) => {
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

// Lấy danh sách từ viết tắt phục vụ quản trị đọc TTS.
export const listTtsAbbreviationsController = async (req, res, next) => {
  try {
    const includeInactive = parseBooleanFlag(req.query?.includeInactive, true);
    const data = await ttsAbbreviationService.listTtsAbbreviations({ includeInactive });
    return res.status(httpStatus.OK).json({
      message: 'Lấy danh sách từ viết tắt TTS thành công.',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

// Lấy chi tiết một từ viết tắt theo id.
export const getTtsAbbreviationByIdController = async (req, res, next) => {
  try {
    const data = await ttsAbbreviationService.getTtsAbbreviationById(req.params.id);
    return res.status(httpStatus.OK).json({
      message: 'Lấy chi tiết từ viết tắt TTS thành công.',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

// Tạo mới cấu hình thay thế từ viết tắt trước khi gửi text lên provider TTS.
export const createTtsAbbreviationController = async (req, res, next) => {
  try {
    const data = await ttsAbbreviationService.createTtsAbbreviation(req.validatedBody);
    return res.status(httpStatus.CREATED).json({
      message: 'Tạo từ viết tắt TTS thành công.',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

// Cập nhật cấu hình từ viết tắt để thay thế text đọc giọng nói chính xác hơn.
export const updateTtsAbbreviationController = async (req, res, next) => {
  try {
    const data = await ttsAbbreviationService.updateTtsAbbreviation(req.params.id, req.validatedBody);
    return res.status(httpStatus.OK).json({
      message: 'Cập nhật từ viết tắt TTS thành công.',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

// Xóa cấu hình từ viết tắt không còn sử dụng.
export const deleteTtsAbbreviationController = async (req, res, next) => {
  try {
    const data = await ttsAbbreviationService.deleteTtsAbbreviation(req.params.id);
    return res.status(httpStatus.OK).json({
      message: 'Xóa từ viết tắt TTS thành công.',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

export default {
  listTtsAbbreviationsController,
  getTtsAbbreviationByIdController,
  createTtsAbbreviationController,
  updateTtsAbbreviationController,
  deleteTtsAbbreviationController,
};
