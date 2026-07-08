import { apiFetch, handleResponse } from 'shared/api/apiClient';

const BASE_URL = '/v1/course-builder';

const courseBuilderApi = {
  // Project APIs
  getAll(params: { page: number; limit: number }) {
    const query = new URLSearchParams(params as any).toString();
    return apiFetch(`${BASE_URL}/projects?${query}`).then(handleResponse);
  },
  getAllProject(params: { page: number; limit: number }) {
    const query = new URLSearchParams(params as any).toString();
    return apiFetch(`${BASE_URL}/projects/all?${query}`).then(handleResponse);
  },
  getProjectDetail: (id: string) => 
    apiFetch(`${BASE_URL}/projects/${id}`).then(handleResponse),
  getPublicProjectDetail: (id: string) =>
    apiFetch(`${BASE_URL}/projects/public/${id}`).then(handleResponse),
  createProject: (data: any) => 
    apiFetch(`${BASE_URL}/projects`, {
      method: 'POST',
      body: JSON.stringify(data),
    }).then(handleResponse),
  updateProject: (id: string, data: any) =>
    apiFetch(`${BASE_URL}/projects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }).then(handleResponse),
  deleteProject: (id: string) => 
    apiFetch(`${BASE_URL}/projects/${id}`, {
      method: 'DELETE',
    }).then(handleResponse),
  publishProject: (id: string, subdomain: string) =>
    apiFetch(`${BASE_URL}/projects/${id}/publish`, {
      method: 'POST',
      body: JSON.stringify({ subdomain }),
    }).then(handleResponse),
  cloneProject: (id: string, name: string) =>
    apiFetch(`${BASE_URL}/projects/${id}/clone`, {
      method: 'POST',
      body: JSON.stringify({ name }),
    }).then(handleResponse),

  // Upload API
  uploadFile: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    // Lưu ý: apiFetch của hệ thống thường tự set Content-Type khi body là FormData, 
    // không nên set thủ công 'Content-Type': 'multipart/form-data' vì mất boundary
    return apiFetch(`${BASE_URL}/upload`, {
      method: 'POST',
      body: formData,
    }).then(handleResponse);
  },
};

export default courseBuilderApi;
