import { apiFetch, handleResponse } from './apiClient';

const BASE_URL = '/api/dictionaries';
const FALLBACK_TEMPLATE_FILE_NAME = 'import_dictionary_template.xlsx';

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
}) => {
  const response = await apiFetch(`${BASE_URL}/auto-annotate/bulk`, {
    method: 'POST',
    body: JSON.stringify({
      dictionaryIds: Array.isArray(dictionaryIds) ? dictionaryIds : [],
      enabled: Boolean(enabled),
    }),
  });

  return handleResponse(response);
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

  const response = await apiFetch(`${BASE_URL}/import/confirm`, {
    method: 'POST',
    body: JSON.stringify({ previewId }),
  });

  return handleResponse(response);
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
