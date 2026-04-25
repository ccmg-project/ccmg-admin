import { sanitizeId } from '../core/questionSharedService.js';

export {
  saveImportPreview,
  getImportPreview,
  removeImportPreview,
  findImportConfirmJob,
  findActiveImportConfirmJobByPreviewId,
  createImportConfirmJob,
  markImportConfirmJobRunning,
  markImportConfirmJobCompleted,
  markImportConfirmJobFailed,
  buildImportConfirmJobResponse,
} from './questionImportStoreService.js';
export { parseMultipleChoiceImportWorkbook } from './questionImportSpreadsheetService.js';
export { buildMultipleChoiceImportPreviewData } from './questionImportPreviewProcessorService.js';
export { processMultipleChoiceImportConfirmQueue } from './questionImportConfirmProcessorService.js';

const hasOwn = (value, key) =>
  Object.prototype.hasOwnProperty.call(value, key);

const throwBadRequest = (message) => {
  const error = new Error(message);
  error.status = 400;
  throw error;
};

const throwNotFound = (message) => {
  const error = new Error(message);
  error.status = 404;
  throw error;
};

// Chuẩn hóa danh mục để mọi API import dùng chung một quy tắc kiểm tra đầu vào.
export const requireQuestionImportCategory = (category) => {
  const sanitizedCategory = sanitizeId(category);
  if (!sanitizedCategory) {
    throwBadRequest('Thiếu thông tin danh mục câu hỏi.');
  }
  return sanitizedCategory;
};

// Lấy phiên quét import và xác thực chặt chẽ theo danh mục.
export const requireQuestionImportPreview = ({
  category,
  previewId,
  getPreview,
}) => {
  const sanitizedCategory = requireQuestionImportCategory(category);
  const normalizedPreviewId = sanitizeId(previewId);
  if (!normalizedPreviewId) {
    throwBadRequest('Thiếu mã phiên quét import.');
  }

  const previewData = typeof getPreview === 'function'
    ? getPreview(normalizedPreviewId)
    : null;
  if (!previewData) {
    throwNotFound('Phiên quét import không còn hiệu lực. Vui lòng quét lại file.');
  }
  if (sanitizeId(previewData?.category) !== sanitizedCategory) {
    throwBadRequest('Danh mục xác nhận không khớp với phiên quét import.');
  }

  return {
    sanitizedCategory,
    normalizedPreviewId,
    previewData,
  };
};

// Lấy thông tin job xác nhận import và chặn trường hợp sai danh mục.
export const requireQuestionImportConfirmJob = ({
  category,
  jobId,
  findJob,
}) => {
  const sanitizedCategory = requireQuestionImportCategory(category);
  const normalizedJobId = sanitizeId(jobId);
  if (!normalizedJobId) {
    throwBadRequest('Thiếu mã job xác nhận import.');
  }

  const job = typeof findJob === 'function'
    ? findJob(normalizedJobId)
    : null;
  if (!job) {
    throwNotFound('Không tìm thấy job xác nhận import hoặc job đã hết hạn.');
  }
  if (sanitizeId(job?.category) !== sanitizedCategory) {
    throwBadRequest('Danh mục không khớp với job xác nhận import.');
  }

  return {
    sanitizedCategory,
    normalizedJobId,
    job,
  };
};

// Chuẩn hóa dữ liệu metadata của phiên quét import để API trả về ổn định.
export const buildMultipleChoiceImportPreviewInfo = (previewData) => {
  const importQueue = Array.isArray(previewData?.importQueue) ? previewData.importQueue : [];
  const results = Array.isArray(previewData?.results) ? previewData.results : [];

  return {
    selectedSheet: sanitizeId(previewData?.selectedSheet),
    sourceFileName: sanitizeId(previewData?.sourceFileName),
    summary: {
      total: results.length,
      createCount: importQueue.filter((item) => item?.action !== 'update').length,
      updateCount: importQueue.filter((item) => item?.action === 'update').length,
      warningCount: results.filter((item) => item?.status === 'warning').length,
      errorCount: results.filter((item) => item?.status === 'error').length,
      skippedCount: results.filter((item) => item?.status === 'skip').length,
    },
  };
};

// Tổng hợp số liệu xác nhận import để response nhất quán giữa các nhánh xử lý.
export const buildMultipleChoiceImportConfirmSummary = ({
  results,
  importedCount,
  createdCount,
  updatedCount,
  queuedCount,
}) => {
  const normalizedResults = Array.isArray(results) ? results : [];

  return {
    total: normalizedResults.length,
    imported: importedCount,
    created: createdCount,
    updated: updatedCount,
    queued: queuedCount,
    valid: normalizedResults.filter((item) => item.status === 'ok').length,
    savable: normalizedResults.filter((item) => item.status === 'ok' || item.status === 'warning').length,
    warnings: normalizedResults.filter((item) => item.status === 'warning').length,
    skipped: normalizedResults.filter((item) => item.status === 'skip').length,
    errors: normalizedResults.filter((item) => item.status === 'error').length,
  };
};

// Chuẩn hóa đầu vào confirmOptions theo đúng quy ước từng điểm gọi.
const normalizeRawConfirmOptions = (
  confirmOptions,
  {
    includeCallbacks = false,
    includeBatchKey = false,
  } = {}
) => {
  const isObjectOption = confirmOptions && typeof confirmOptions === 'object';
  if (!isObjectOption) {
    return { editorInfo: confirmOptions };
  }

  const recognizedKeys = ['mode', 'persistHandler', 'editorInfo'];
  if (includeCallbacks) {
    recognizedKeys.push('onCompleted', 'onFailed');
  }
  if (includeBatchKey) {
    recognizedKeys.push('batch');
  }

  const hasRecognizedKey = recognizedKeys.some((key) => hasOwn(confirmOptions, key));
  return hasRecognizedKey ? confirmOptions : { editorInfo: confirmOptions };
};

// Trả về cấu trúc options thống nhất để service chính chỉ còn điều phối nghiệp vụ.
export const normalizeQuestionImportConfirmOptions = (
  confirmOptions,
  {
    includeCallbacks = false,
    includeBatchKey = false,
  } = {}
) => {
  const normalized = normalizeRawConfirmOptions(confirmOptions, {
    includeCallbacks,
    includeBatchKey,
  });
  const mode = normalized?.mode === 'approval_queue' ? 'approval_queue' : 'direct';
  const persistHandler = typeof normalized?.persistHandler === 'function'
    ? normalized.persistHandler
    : null;
  const editorInfo = normalized?.editorInfo || null;
  const batch = normalized?.batch || null;
  const currentBatchId = sanitizeId(normalized?.batch?.batchId);
  const onCompleted = includeCallbacks && typeof normalized?.onCompleted === 'function'
    ? normalized.onCompleted
    : null;
  const onFailed = includeCallbacks && typeof normalized?.onFailed === 'function'
    ? normalized.onFailed
    : null;

  return {
    mode,
    persistHandler,
    editorInfo,
    batch,
    currentBatchId,
    onCompleted,
    onFailed,
    executionOptions: {
      mode,
      persistHandler,
      editorInfo,
      batch,
    },
  };
};

const countStatus = (results, status) =>
  results.filter((item) => item.status === status).length;

// Tính nhanh thống kê cho bước quét trước khi lưu để đảm bảo frontend nhận đúng số liệu.
export const buildMultipleChoiceImportScanSummary = ({
  results,
  importQueue,
}) => {
  const normalizedResults = Array.isArray(results) ? results : [];
  const normalizedImportQueue = Array.isArray(importQueue) ? importQueue : [];

  return {
    total: normalizedResults.length,
    valid: countStatus(normalizedResults, 'ok'),
    savable: normalizedImportQueue.length,
    createReady: normalizedImportQueue.filter((item) => item?.action === 'create').length,
    updateReady: normalizedImportQueue.filter((item) => item?.action === 'update').length,
    warnings: countStatus(normalizedResults, 'warning'),
    skipped: countStatus(normalizedResults, 'skip'),
    errors: countStatus(normalizedResults, 'error'),
  };
};

// Tính thống kê cho luồng lưu trực tiếp từ file import.
export const buildMultipleChoiceImportPersistSummary = ({
  results,
  createdCount,
  updatedCount,
}) => {
  const normalizedResults = Array.isArray(results) ? results : [];

  return {
    total: normalizedResults.length,
    imported: createdCount + updatedCount,
    created: createdCount,
    updated: updatedCount,
    valid: countStatus(normalizedResults, 'ok'),
    savable: countStatus(normalizedResults, 'ok') + countStatus(normalizedResults, 'warning'),
    warnings: countStatus(normalizedResults, 'warning'),
    skipped: countStatus(normalizedResults, 'skip'),
    errors: countStatus(normalizedResults, 'error'),
  };
};

// Chuẩn hóa validate file buffer để tất cả nhánh import dùng chung thông báo lỗi.
export const requireQuestionImportFileBuffer = (fileBuffer) => {
  if (!fileBuffer || !(fileBuffer instanceof Buffer)) {
    throwBadRequest('Không tìm thấy dữ liệu file cần import.');
  }
  return fileBuffer;
};

// Xử lý vòng lặp lưu hàng đợi import và cập nhật lại trạng thái theo từng dòng.
export const persistMultipleChoiceImportQueue = async ({
  importQueue,
  results,
  sanitizedCategory,
  editorInfo,
  executeUpdate,
  executeCreate,
}) => {
  const normalizedImportQueue = Array.isArray(importQueue) ? importQueue : [];
  const normalizedResults = Array.isArray(results) ? results : [];
  const writableResultMap = new Map(
    normalizedResults
      .filter((result) => result.status === 'ok' || result.status === 'warning')
      .map((result) => [result.rowIndex, result])
  );

  let createdCount = 0;
  let updatedCount = 0;

  for (const item of normalizedImportQueue) {
    const resultItem = writableResultMap.get(item.rowIndex);

    try {
      const payload = {
        ...item.payload,
        ...(editorInfo ? { lastEditedBy: editorInfo } : {}),
      };

      if (item.action === 'update') {
        const targetId = sanitizeId(item.targetId);
        if (!targetId) {
          throwBadRequest('Thiếu targetId để cập nhật câu hỏi khi import.');
        }

        await executeUpdate({
          category: sanitizedCategory,
          targetId,
          payload,
          editorInfo,
        });
        updatedCount += 1;

        if (resultItem) {
          resultItem.message = 'Đã cập nhật.';
        }
      } else {
        await executeCreate({
          category: sanitizedCategory,
          payload,
          editorInfo,
        });
        createdCount += 1;

        if (resultItem) {
          resultItem.message = 'Đã tạo mới.';
        }
      }
    } catch (error) {
      if (resultItem) {
        resultItem.status = 'error';
        resultItem.message = error.message || 'Không thể xử lý câu hỏi import.';
      }
    }
  }

  return {
    results: normalizedResults,
    createdCount,
    updatedCount,
  };
};
