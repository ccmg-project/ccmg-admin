import multer from 'multer';
import path from 'path';

const storage = multer.memoryStorage();
const MAX_EXCEL_FILE_SIZE = 20 * 1024 * 1024; // Giới hạn 20MB

// Danh sách định dạng file import được hỗ trợ
const ALLOWED_EXTENSIONS_LIST = ['.xlsx', '.xls', '.xlsm', '.xlsb', '.csv', '.tsv', '.ods'];
const ALLOWED_EXTENSIONS = new Set(ALLOWED_EXTENSIONS_LIST);

const ALLOWED_MIME_TYPES = new Set([
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'application/vnd.ms-excel.sheet.macroenabled.12',
  'application/vnd.ms-excel.sheet.binary.macroenabled.12',
  'application/vnd.oasis.opendocument.spreadsheet',
  'text/csv',
  'text/tab-separated-values',
  'application/csv',
  'text/plain',
  'application/octet-stream',
]);

const buildFileError = (message, code) => {
  const error = new Error(message);
  error.status = 400;
  error.code = code;
  return error;
};

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    cb(
      buildFileError(
        `Định dạng file không hợp lệ. Chỉ chấp nhận: ${ALLOWED_EXTENSIONS_LIST.join(', ')}.`,
        'INVALID_FILE_EXTENSION'
      ),
      false
    );
    return;
  }

  const mimeType = (file.mimetype || '').toLowerCase();
  if (mimeType && !ALLOWED_MIME_TYPES.has(mimeType)) {
    cb(buildFileError('Loại MIME của file không hợp lệ cho import bảng tính.', 'INVALID_FILE_MIME'), false);
    return;
  }

  cb(null, true);
};

const uploadExcel = multer({
  storage,
  limits: {
    fileSize: MAX_EXCEL_FILE_SIZE,
  },
  fileFilter,
});

export default uploadExcel;
