import { apiFetch, handleResponse } from './apiClient';

const BASE_URL = '/api/dictionaries';

// Lấy danh sách từ điển (có hỗ trợ search)
export const fetchDictionaries = async (params = {}) => {
  const queryString = new URLSearchParams(params).toString();
  const url = queryString ? `${BASE_URL}?${queryString}` : BASE_URL;

  const response = await apiFetch(url, {
    method: 'GET',
  });

  return handleResponse(response);
};

// Lấy chi tiết một từ điển
export const getDictionary = async (id) => {
  const response = await apiFetch(`${BASE_URL}/${id}`, {
    method: 'GET',
  });

  return handleResponse(response);
};

// Tạo mới từ điển
export const createDictionary = async (payload) => {
  const response = await apiFetch(BASE_URL, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  return handleResponse(response);
};

// Cập nhật từ điển
export const updateDictionary = async (id, payload) => {
  const response = await apiFetch(`${BASE_URL}/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

  return handleResponse(response);
};

// Xóa từ điển
export const deleteDictionary = async (id) => {
  const response = await apiFetch(`${BASE_URL}/${id}`, {
    method: 'DELETE',
  });

  if (response.status === 204) return true;
  return handleResponse(response);
};

// Kiểm tra thuật ngữ trùng
export const checkDuplicateDictionary = async (term, excludeId = null) => {
  const query = new URLSearchParams({
    term,
    ...(excludeId && { excludeId }),
  });

  const response = await apiFetch(`${BASE_URL}/check-duplicate?${query.toString()}`);
  return handleResponse(response);
};

export default {
  fetchDictionaries,
  getDictionary,
  createDictionary,
  updateDictionary,
  deleteDictionary,
  checkDuplicateDictionary,
};
