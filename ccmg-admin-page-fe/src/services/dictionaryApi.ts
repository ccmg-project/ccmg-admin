import { apiFetch, handleResponse } from './apiClient';
import type { ApiResponse, AsyncJobResult } from '../shared/types/api';
import type {
  DictionaryBulkAutoAnnotateProgressHandler,
  DictionaryBulkAutoAnnotateResult,
  DictionaryImportConfirmResult,
  DictionaryImportPreviewResult,
  DictionaryItem,
  DictionaryPayload,
} from '../features/dictionaries/types';

const BASE_URL = '/api/dictionaries';
const FALLBACK_TEMPLATE_FILE_NAME = 'import_dictionary_template.xlsx';
const IMPORT_CONFIRM_POLL_INTERVAL_MS = 1500;
const IMPORT_CONFIRM_POLL_TIMEOUT_MS = 10 * 60 * 1000;
const BULK_ACTION_POLL_INTERVAL_MS = 2000;
const BULK_ACTION_POLL_TIMEOUT_MS = 10 * 60 * 1000;

type DictionaryQueryParams = {
  search?: string;
};

type BulkToggleDictionaryAutoAnnotateInput = {
  dictionaryIds?: string[];
  enabled?: boolean;
  async?: boolean;
  onProgress?: DictionaryBulkAutoAnnotateProgressHandler | null;
};

const wait = (ms: number) => new Promise((resolve) => {
  setTimeout(resolve, ms);
});

const unwrapResponseData = <T>(payload: ApiResponse<T> | T): T => (
  (payload as ApiResponse<T>)?.data ?? (payload as T)
);

const getErrorMessage = (error: unknown, fallbackMessage: string) => (
  error instanceof Error ? error.message : fallbackMessage
);

const getFileNameFromContentDisposition = (value: string | null) => {
  if (!value) return '';

  const utf8Match = value.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    return decodeURIComponent(utf8Match[1]);
  }

  const plainMatch = value.match(/filename="?([^";]+)"?/i);
  return plainMatch?.[1] || '';
};

const downloadExcelFromApi = async (url: string, fallbackFileName: string) => {
  const response = await apiFetch(url);
  if (!response.ok) {
    await handleResponse(response);
  }

  // Tên file ưu tiên lấy từ header backend, fallback giữ tên ổn định cho trình duyệt.
  const fileName =
    getFileNameFromContentDisposition(response.headers.get('content-disposition')) ||
    fallbackFileName;
  const blob = await response.blob();

  // Tải file bằng object URL để không cần điều hướng khỏi trang hiện tại.
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(objectUrl);
};

const normalizeAsyncJobStatus = (value: unknown) => String(value || '').trim().toLowerCase();

const resolveDictionaryBulkAsyncResponse = async (
  payload: ApiResponse<AsyncJobResult<DictionaryBulkAutoAnnotateResult>>,
  fallbackMessage = '',
  onProgress: DictionaryBulkAutoAnnotateProgressHandler | null = null
) => {
  const data = unwrapResponseData(payload);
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
    const jobPayload = await handleResponse(jobResponse) as ApiResponse<AsyncJobResult<DictionaryBulkAutoAnnotateResult>>;
    const jobData = unwrapResponseData(jobPayload);
    const status = normalizeAsyncJobStatus(jobData?.status);

    // Callback tiến độ giúp màn hình gọi API có thể hiển thị trạng thái xử lý nền khi cần.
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

export const fetchDictionaries = async (params: DictionaryQueryParams = {}) => {
  const queryString = new URLSearchParams(params).toString();
  const url = queryString ? `${BASE_URL}?${queryString}` : BASE_URL;

  const response = await apiFetch(url, {
    method: 'GET',
  });

  return handleResponse(response) as Promise<ApiResponse<DictionaryItem[]>>;
};

export const getDictionary = async (id: string) => {
  const response = await apiFetch(`${BASE_URL}/${id}`, {
    method: 'GET',
  });

  return handleResponse(response) as Promise<ApiResponse<DictionaryItem>>;
};

export const createDictionary = async (payload: DictionaryPayload) => {
  const response = await apiFetch(BASE_URL, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  return handleResponse(response) as Promise<ApiResponse<DictionaryItem>>;
};

export const updateDictionary = async (id: string, payload: DictionaryPayload | Partial<DictionaryItem>) => {
  const response = await apiFetch(`${BASE_URL}/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

  return handleResponse(response) as Promise<ApiResponse<DictionaryItem>>;
};

export const toggleDictionaryAutoAnnotate = async (id: string, enabled: boolean) => (
  updateDictionary(id, { autoAnnotateEnabled: Boolean(enabled) })
);

export const bulkToggleDictionaryAutoAnnotate = async ({
  dictionaryIds = [],
  enabled = true,
  async = true,
  onProgress = null,
}: BulkToggleDictionaryAutoAnnotateInput = {}) => {
  const response = await apiFetch(`${BASE_URL}/auto-annotate/bulk`, {
    method: 'POST',
    body: JSON.stringify({
      dictionaryIds: Array.isArray(dictionaryIds) ? dictionaryIds : [],
      enabled: Boolean(enabled),
      async: Boolean(async),
    }),
  });

  const payload = await handleResponse(response) as ApiResponse<AsyncJobResult<DictionaryBulkAutoAnnotateResult>>;
  return resolveDictionaryBulkAsyncResponse(
    payload,
    enabled
      ? 'Đã bật tự động chú thích hàng loạt thành công.'
      : 'Đã tắt tự động chú thích hàng loạt thành công.',
    onProgress
  );
};

export const deleteDictionary = async (id: string) => {
  const response = await apiFetch(`${BASE_URL}/${id}`, {
    method: 'DELETE',
  });

  if (response.status === 204) return true;
  return handleResponse(response) as Promise<ApiResponse<DictionaryItem>>;
};

export const checkDuplicateDictionary = async (term: string, excludeId: string | null = null) => {
  const query = new URLSearchParams({
    term,
    ...(excludeId && { excludeId }),
  });

  const response = await apiFetch(`${BASE_URL}/check-duplicate?${query.toString()}`);
  return handleResponse(response) as Promise<{ exists: boolean }>;
};

export const importDictionariesFromSpreadsheet = async (file: File | null, sheetName = '') => {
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

  return handleResponse(response) as Promise<ApiResponse<DictionaryImportPreviewResult>>;
};

export const confirmDictionariesImport = async (previewId: string) => {
  if (!previewId) {
    throw new Error('Thiếu mã phiên quét import.');
  }

  // Luôn yêu cầu backend xử lý nền để tránh request confirm bị giữ quá lâu khi file lớn.
  const response = await apiFetch(`${BASE_URL}/import/confirm`, {
    method: 'POST',
    body: JSON.stringify({ previewId, async: true }),
  });

  const payload = await handleResponse(response) as ApiResponse<AsyncJobResult<DictionaryImportConfirmResult>>;
  const data = unwrapResponseData(payload);
  const mode = typeof data?.mode === 'string' ? data.mode.trim().toLowerCase() : '';
  const jobId = typeof data?.jobId === 'string' ? data.jobId.trim() : '';

  // Backend sync cũ vẫn được hỗ trợ để tránh lỗi nếu môi trường chưa deploy đủ endpoint job.
  if (mode !== 'async' || !jobId) {
    return payload as unknown as ApiResponse<DictionaryImportConfirmResult>;
  }

  const startedAt = Date.now();
  while (Date.now() - startedAt <= IMPORT_CONFIRM_POLL_TIMEOUT_MS) {
    const jobResponse = await apiFetch(`${BASE_URL}/import/confirm/jobs/${jobId}`);
    const jobPayload = await handleResponse(jobResponse) as ApiResponse<AsyncJobResult<DictionaryImportConfirmResult>>;
    const jobData = unwrapResponseData(jobPayload);
    const status = normalizeAsyncJobStatus(jobData?.status);

    if (status === 'completed') {
      return {
        ...payload,
        message: jobPayload?.message || payload?.message || 'Lưu import từ điển thành công.',
        data: jobData?.result || null,
      } as ApiResponse<DictionaryImportConfirmResult>;
    }

    if (status === 'failed') {
      throw new Error(jobData?.error?.message || 'Xác nhận import từ điển thất bại.');
    }

    await wait(IMPORT_CONFIRM_POLL_INTERVAL_MS);
  }

  throw new Error('Hệ thống đang xử lý import từ điển nhưng vượt thời gian chờ. Vui lòng kiểm tra lại sau ít phút.');
};

export const downloadDictionaryImportTemplate = async () => {
  try {
    await downloadExcelFromApi(`${BASE_URL}/import/template`, FALLBACK_TEMPLATE_FILE_NAME);
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Không thể tải file Excel mẫu.'));
  }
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
