import { apiFetch, handleResponse } from 'shared/api/apiClient';
import { validateApi } from 'shared/api/validate';
import { dictionaryItemSchema, dictionaryListSchema } from './dictionarySchemas';
import type { ApiResponse, AsyncJobResult } from 'shared/types/api';
import {
  downloadFileFromApi,
  getErrorMessage,
  normalizeAsyncJobStatus,
  toQueryString,
  unwrapResponseData,
  wait,
} from 'shared/api/apiHelpers';
import type {
  DictionaryBulkAutoAnnotateProgressHandler,
  DictionaryBulkAutoAnnotateResult,
  DictionaryImportConfirmResult,
  DictionaryImportPreviewResult,
  DictionaryItem,
  DictionaryPayload,
} from '../types';

const BASE_URL = '/v1/dictionaries';
const FALLBACK_TEMPLATE_FILE_NAME = 'import_dictionary_template.xlsx';
const IMPORT_CONFIRM_POLL_INTERVAL_MS = 1500;
const IMPORT_CONFIRM_POLL_TIMEOUT_MS = 10 * 60 * 1000;
const BULK_ACTION_POLL_INTERVAL_MS = 2000;
const BULK_ACTION_POLL_TIMEOUT_MS = 10 * 60 * 1000;

type DictionaryQueryParams = {
  search?: string;
  page?: number;
  limit?: number;
};

type BulkToggleDictionaryAutoAnnotateInput = {
  dictionaryIds?: string[];
  enabled?: boolean;
  onProgress?: DictionaryBulkAutoAnnotateProgressHandler | null;
};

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

const DICTIONARY_FETCH_PAGE_SIZE = 100;

export const fetchDictionaries = async (params: DictionaryQueryParams = {}) => {
  const url = `${BASE_URL}${toQueryString(params)}`;

  const response = await apiFetch(url, {
    method: 'GET',
  });

  const payload = await handleResponse(response) as ApiResponse<DictionaryItem[]>;
  // Validate the list as a side effect (log-based); the raw payload is returned unchanged.
  validateApi(dictionaryListSchema, Array.isArray(payload?.data) ? payload.data : [], 'dictionaries.fetchDictionaries');
  return payload;
};

export const fetchAllDictionaries = async (params: DictionaryQueryParams = {}) => {
  const firstPage = await fetchDictionaries({
    ...params,
    page: 1,
    limit: DICTIONARY_FETCH_PAGE_SIZE,
  });
  const firstItems = Array.isArray(firstPage.data) ? firstPage.data : [];
  const pagination = firstPage.meta || firstPage.pagination || {};
  const totalPages = Math.max(1, Number(pagination.totalPages || 1));

  // API trả phân trang trong meta, nên màn client-side cần gom đủ các trang trước khi tự phân trang.
  if (totalPages <= 1) {
    return firstItems;
  }

  const remainingPages = Array.from({ length: totalPages - 1 }, (_, index) => index + 2);
  const responses = await Promise.all(
    remainingPages.map((page) => fetchDictionaries({
      ...params,
      page,
      limit: DICTIONARY_FETCH_PAGE_SIZE,
    }))
  );

  return responses.reduce<DictionaryItem[]>(
    (items, response) => items.concat(Array.isArray(response.data) ? response.data : []),
    firstItems
  );
};

export const getDictionary = async (id: string) => {
  const response = await apiFetch(`${BASE_URL}/${id}`, {
    method: 'GET',
  });

  const payload = await handleResponse(response) as ApiResponse<DictionaryItem>;
  // Validate the item as a side effect (log-based); the raw payload is returned unchanged.
  validateApi(dictionaryItemSchema, payload?.data ?? {}, 'dictionaries.getDictionary');
  return payload;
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
  onProgress = null,
}: BulkToggleDictionaryAutoAnnotateInput = {}) => {
  const response = await apiFetch(`${BASE_URL}/auto-annotate/bulk`, {
    method: 'POST',
    body: JSON.stringify({
      dictionaryIds: Array.isArray(dictionaryIds) ? dictionaryIds : [],
      enabled: Boolean(enabled),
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
  const query = toQueryString({
    term,
    ...(excludeId && { excludeId }),
  });

  const response = await apiFetch(`${BASE_URL}/check-duplicate${query}`);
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
    await downloadFileFromApi(`${BASE_URL}/import/template`, {
      fallbackFileName: FALLBACK_TEMPLATE_FILE_NAME,
    });
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Không thể tải file Excel mẫu.'));
  }
};

export default {
  fetchDictionaries,
  fetchAllDictionaries,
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

const dictionaryDefinitionCache = new Map<string, string>();
const dictionaryDefinitionPending = new Map<string, Promise<string>>();

export const getDictionaryDefinitionById = async (dictionaryId: string) => {
  const normalizedId = String(dictionaryId || '').trim();
  if (!normalizedId) return '';

  if (dictionaryDefinitionCache.has(normalizedId)) {
    return dictionaryDefinitionCache.get(normalizedId) || '';
  }

  if (dictionaryDefinitionPending.has(normalizedId)) {
    return dictionaryDefinitionPending.get(normalizedId);
  }

  const pendingPromise = (async () => {
    try {
      const payload = await getDictionary(normalizedId);
      const definition = String(payload?.data?.translations?.['vi']?.definition || 
Object.values(payload?.data?.translations || {})[0]?.definition || '').trim();
      dictionaryDefinitionCache.set(normalizedId, definition);
      return definition;
    } catch {
      dictionaryDefinitionCache.set(normalizedId, '');
      return '';
    } finally {
      dictionaryDefinitionPending.delete(normalizedId);
    }
  })();

  dictionaryDefinitionPending.set(normalizedId, pendingPromise as Promise<string>);
  return pendingPromise;
};
