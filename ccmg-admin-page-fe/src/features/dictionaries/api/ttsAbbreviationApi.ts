import { apiFetch, handleResponse } from 'shared/api/apiClient';
import { validateApi } from 'shared/api/validate';
import { ttsAbbreviationListSchema } from './dictionarySchemas';
import type { ApiResponse } from 'shared/types/api';
import type { TtsAbbreviationItem, TtsAbbreviationPayload } from '../types';

const BASE_URL = '/v1/tts-abbreviations';

type FetchTtsAbbreviationParams = {
  includeInactive?: boolean;
};

// Tạo query string ổn định để endpoint nhận đúng trạng thái lọc dữ liệu.
const buildFetchQuery = ({ includeInactive = true }: FetchTtsAbbreviationParams = {}) => (
  new URLSearchParams({ includeInactive: String(Boolean(includeInactive)) }).toString()
);

// Lấy danh sách từ viết tắt phục vụ chức năng đọc giọng nói.
export const fetchTtsAbbreviations = async (
  params: FetchTtsAbbreviationParams = {}
): Promise<ApiResponse<TtsAbbreviationItem[]>> => {
  const query = buildFetchQuery(params);
  const response = await apiFetch(`${BASE_URL}?${query}`, {
    method: 'GET',
  });

  const payload = await handleResponse(response) as ApiResponse<TtsAbbreviationItem[]>;
  // Validate the list as a side effect (log-based); the raw payload is returned unchanged.
  validateApi(ttsAbbreviationListSchema, Array.isArray(payload?.data) ? payload.data : [], 'dictionaries.fetchTtsAbbreviations');
  return payload;
};

// Tạo mới một từ viết tắt TTS với payload đã chuẩn hóa từ giao diện.
export const createTtsAbbreviation = async (
  payload: TtsAbbreviationPayload
): Promise<ApiResponse<TtsAbbreviationItem>> => {
  const response = await apiFetch(BASE_URL, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  return handleResponse(response);
};

// Cập nhật một từ viết tắt TTS theo id, không xử lý logic UI trong tầng API.
export const updateTtsAbbreviation = async (
  id: string,
  payload: TtsAbbreviationPayload
): Promise<ApiResponse<TtsAbbreviationItem>> => {
  const response = await apiFetch(`${BASE_URL}/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

  return handleResponse(response);
};

// Xóa một từ viết tắt TTS theo id và để backend quyết định trạng thái dữ liệu.
export const deleteTtsAbbreviation = async (
  id: string
): Promise<ApiResponse<TtsAbbreviationItem>> => {
  const response = await apiFetch(`${BASE_URL}/${id}`, {
    method: 'DELETE',
  });

  return handleResponse(response);
};

export default {
  fetchTtsAbbreviations,
  createTtsAbbreviation,
  updateTtsAbbreviation,
  deleteTtsAbbreviation,
};
