import { apiFetch, handleResponse } from './apiClient';

const BASE_URL = '/api/dictionaries';
const FALLBACK_TEMPLATE_FILE_NAME = 'import_dictionary_template.xlsx';
const IMPORT_CONFIRM_POLL_INTERVAL_MS = 1500;
const IMPORT_CONFIRM_POLL_TIMEOUT_MS = 10 * 60 * 1000;
const BULK_ACTION_POLL_INTERVAL_MS = 2000;
const BULK_ACTION_POLL_TIMEOUT_MS = 10 * 60 * 1000;

const wait = (ms) => new Promise((resolve) => {
  setTimeout(resolve, ms);
});

const getFileNameFromContentDisposition = (value) => {
  if (!value) return '';

  const utf8Match = value.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    return decodeURIComponent(utf8Match[1]);
  }

  const plainMatch = value.match(/filename=\"?([^\";]+)\"?/i);
  return plainMatch?.[1] || '';
};

const downloadExcelFromApi = async (url, fallbackFileName) => {
  const response = await apiFetch(url);
  if (!response.ok) {
    await handleResponse(response);
  }

  const fileName =
    getFileNameFromContentDisposition(response.headers.get('content-disposition')) ||
    fallbackFileName;
  const blob = await response.blob();

  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(objectUrl);
};

// Polling trạng thái job bật/tắt chú thích hàng loạt để nhận kết quả cuối cùng.
const resolveDictionaryBulkAsyncResponse = async (
  payload,
  fallbackMessage = '',
  onProgress = null
) => {
  const data = payload?.data || payload;
  const mode = typeof data?.mode === 'string' ? data.mode.trim().toLowerCase() : '';
  const jobId = typeof data?.jobId === 'string' ? data.jobId.trim() : '';
  if (mode !== 'async' || !jobId) {
    return payload;
  }

  const startedAt = Date.now();
  while (Date.now() - startedAt <= BULK_ACTION_POLL_TIMEOUT_MS) {
    const jobResponse = await apiFetch(`${BASE_URL}/auto-annotate/bulk/jobs/${jobId}`, {
      method: 'GET',
    });
    const jobPayload = await handleResponse(jobResponse);
    const jobData = jobPayload?.data || jobPayload;
    const status = typeof jobData?.status === 'string' ? jobData.status.trim().toLowerCase() : '';
    if (typeof onProgress === 'function') {
      onProgress(jobData?.progress || null, jobData || null);
    }

    if (status === 'completed') {
      return jobData?.result || {
        message: fallbackMessage || 'Đã xử lý cập nhật chú thích hàng loạt thành công.',
        data: null,
      };
    }

    if (status === 'failed') {
      throw new Error(jobData?.error?.message || 'Xử lý cập nhật chú thích hàng loạt thất bại.');
    }

    await wait(BULK_ACTION_POLL_INTERVAL_MS);
  }

  throw new Error('Hệ thống đang xử lý dữ liệu nhưng vượt thời gian chờ. Vui lòng kiểm tra lại sau ít phút.');
};

// Lấy danh sách từ điển (có hỗ trợ search).
export const fetchDictionaries = async (params = {}) => {
  const queryString = new URLSearchParams(params).toString();
  const url = queryString ? `${BASE_URL}?${queryString}` : BASE_URL;

  const response = await apiFetch(url, {
    method: 'GET',
  });

  return handleResponse(response);
};

// Lấy chi tiết một mục từ.
export const getDictionary = async (id) => {
  const response = await apiFetch(`${BASE_URL}/${id}`, {
    method: 'GET',
  });

  return handleResponse(response);
};

// Tạo mới từ điển.
export const createDictionary = async (payload) => {
  const response = await apiFetch(BASE_URL, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  return handleResponse(response);
};

// Cập nhật từ điển.
export const updateDictionary = async (id, payload) => {
  const response = await apiFetch(`${BASE_URL}/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

  return handleResponse(response);
};

// Bật/tắt tự động chú thích theo thuật ngữ trên toàn bộ câu hỏi.
export const toggleDictionaryAutoAnnotate = async (id, enabled) => {
  return updateDictionary(id, { autoAnnotateEnabled: Boolean(enabled) });
};

// Bật/tắt tự động chú thích hàng loạt cho nhiều thuật ngữ.
export const bulkToggleDictionaryAutoAnnotate = async ({
  dictionaryIds = [],
  enabled = true,
  async = true,
  onProgress = null,
}) => {
  const response = await apiFetch(`${BASE_URL}/auto-annotate/bulk`, {
    method: 'POST',
    body: JSON.stringify({
      dictionaryIds: Array.isArray(dictionaryIds) ? dictionaryIds : [],
      enabled: Boolean(enabled),
      async: Boolean(async),
    }),
  });

  const payload = await handleResponse(response);
  return resolveDictionaryBulkAsyncResponse(
    payload,
    enabled
      ? '\u0110\u00e3 b\u1eadt t\u1ef1 \u0111\u1ed9ng ch\u00fa th\u00edch h\u00e0ng lo\u1ea1t th\u00e0nh c\u00f4ng.'
      : '\u0110\u00e3 t\u1eaft t\u1ef1 \u0111\u1ed9ng ch\u00fa th\u00edch h\u00e0ng lo\u1ea1t th\u00e0nh c\u00f4ng.',
    onProgress
  );
};

// Xóa từ điển.
export const deleteDictionary = async (id) => {
  const response = await apiFetch(`${BASE_URL}/${id}`, {
    method: 'DELETE',
  });

  if (response.status === 204) return true;
  return handleResponse(response);
};

// Kiểm tra thuật ngữ trùng.
export const checkDuplicateDictionary = async (term, excludeId = null) => {
  const query = new URLSearchParams({
    term,
    ...(excludeId && { excludeId }),
  });

  const response = await apiFetch(`${BASE_URL}/check-duplicate?${query.toString()}`);
  return handleResponse(response);
};

// Quét file import từ điển.
export const importDictionariesFromSpreadsheet = async (file, sheetName = '') => {
  if (!file) {
    throw new Error('Vui lòng chọn file để import.');
  }

  const formData = new FormData();
  formData.append('file', file);
  if (sheetName) {
    formData.append('sheetName', sheetName);
  }

  const response = await apiFetch(`${BASE_URL}/import`, {
    method: 'POST',
    body: formData,
  });

  return handleResponse(response);
};

// Xác nhận lưu dữ liệu import từ điển.
export const confirmDictionariesImport = async (previewId) => {
  if (!previewId) {
    throw new Error('Thiếu mã phiên quét import.');
  }

  // Gửi xác nhận theo chế độ async để tránh timeout khi file import có nhiều thuật ngữ.
  const response = await apiFetch(`${BASE_URL}/import/confirm`, {
    method: 'POST',
    body: JSON.stringify({ previewId, async: true }),
  });

  const payload = await handleResponse(response);
  const data = payload?.data || payload;
  const mode = typeof data?.mode === 'string' ? data.mode.trim().toLowerCase() : '';
  const jobId = typeof data?.jobId === 'string' ? data.jobId.trim() : '';

  // Tương thích ngược với backend sync: nếu không có jobId thì dùng kết quả trả về trực tiếp.
  if (mode !== 'async' || !jobId) {
    return payload;
  }

  const startedAt = Date.now();
  while (Date.now() - startedAt <= IMPORT_CONFIRM_POLL_TIMEOUT_MS) {
    const jobResponse = await apiFetch(`${BASE_URL}/import/confirm/jobs/${jobId}`);
    const jobPayload = await handleResponse(jobResponse);
    const jobData = jobPayload?.data || jobPayload;
    const status = typeof jobData?.status === 'string' ? jobData.status.trim().toLowerCase() : '';

    if (status === 'completed') {
      return {
        ...payload,
        message: jobPayload?.message || payload?.message || 'Lưu import từ điển thành công.',
        data: jobData?.result || null,
      };
    }

    if (status === 'failed') {
      throw new Error(jobData?.error?.message || 'Xác nhận import từ điển thất bại.');
    }

    await wait(IMPORT_CONFIRM_POLL_INTERVAL_MS);
  }

  throw new Error('Hệ thống đang xử lý import từ điển nhưng vượt thời gian chờ. Vui lòng kiểm tra lại sau ít phút.');
};

// Tải file Excel mẫu import từ điển.
export const downloadDictionaryImportTemplate = async () => {
  await downloadExcelFromApi(`${BASE_URL}/import/template`, FALLBACK_TEMPLATE_FILE_NAME);
};

export default {
  fetchDictionaries,
  getDictionary,
  createDictionary,
  updateDictionary,
  toggleDictionaryAutoAnnotate,
  bulkToggleDictionaryAutoAnnotate,
  deleteDictionary,
  checkDuplicateDictionary,
  importDictionariesFromSpreadsheet,
  confirmDictionariesImport,
  downloadDictionaryImportTemplate,
};
