import { apiFetch, handleResponse } from './apiClient';

const BASE_URL = '/api/tts-abbreviations';

// Lấy danh sách từ viết tắt phục vụ TTS.
export const fetchTtsAbbreviations = async ({ includeInactive = true } = {}) => {
  const query = new URLSearchParams({ includeInactive: String(Boolean(includeInactive)) }).toString();
  const response = await apiFetch(`${BASE_URL}?${query}`, {
    method: 'GET',
  });
  return handleResponse(response);
};

// Tạo mới một từ viết tắt TTS.
export const createTtsAbbreviation = async (payload) => {
  const response = await apiFetch(BASE_URL, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return handleResponse(response);
};

// Cập nhật một từ viết tắt TTS theo id.
export const updateTtsAbbreviation = async (id, payload) => {
  const response = await apiFetch(`${BASE_URL}/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return handleResponse(response);
};

// Xóa một từ viết tắt TTS theo id.
export const deleteTtsAbbreviation = async (id) => {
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
