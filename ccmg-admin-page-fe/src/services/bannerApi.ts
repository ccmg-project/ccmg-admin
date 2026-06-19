import { apiFetch, handleResponse } from './apiClient';
import type { BannerApprovalResponse, BannerItem } from '../features/banners/types';

const BASE_URL = '/v1/banners';

type DuplicateBannerResponse = {
  exists?: boolean;
  [key: string]: unknown;
};

const sanitizeFormData = (formData: FormData): FormData => {
  // Loại bỏ field rỗng để backend không validate chuỗi rỗng như dữ liệu thật.
  const sanitizedFormData = new FormData();
  formData.forEach((value, key) => {
    if (value === '') return;
    sanitizedFormData.append(key, value);
  });
  return sanitizedFormData;
};

const normalizeApprovalQueuePayload = (payload: any): BannerApprovalResponse | null => {
  // Chuẩn hóa response chờ duyệt để các màn hình mutation xử lý cùng một kiểu dữ liệu.
  const request = payload?.approvalRequest || payload?.data || null;
  const requestId = request?.requestId;
  const status = request?.status;

  if (!requestId || !status) return null;

  return {
    queued: true,
    message: payload.message || 'Đã gửi yêu cầu chờ duyệt.',
    request,
    data: payload.data || null,
  };
};

export const getBanners = async (): Promise<BannerItem[]> => {
  // Trả về mảng thuần để hook tìm kiếm, kéo thả và phân trang dùng trực tiếp.
  const response = await apiFetch(BASE_URL);
  const payload = await handleResponse(response);
  return Array.isArray(payload?.data) ? payload.data : [];
};

export const createBanner = async (formData: FormData): Promise<BannerApprovalResponse> => {
  // Tạo banner bằng multipart để backend nhận file ảnh trong field "image".
  const response = await apiFetch(BASE_URL, {
    method: 'POST',
    body: sanitizeFormData(formData),
  });
  const payload = await handleResponse(response);
  return normalizeApprovalQueuePayload(payload) || payload;
};

export const updateBanner = async (
  id: string,
  formData: FormData
): Promise<BannerApprovalResponse> => {
  // Cập nhật metadata và ảnh mới trong cùng request khi người dùng thay ảnh.
  const response = await apiFetch(`${BASE_URL}/${id}`, {
    method: 'PATCH',
    body: sanitizeFormData(formData),
  });
  const payload = await handleResponse(response);
  return normalizeApprovalQueuePayload(payload) || payload;
};

export const deleteBanner = async (id: string): Promise<BannerApprovalResponse> => {
  // Xóa có thể trả approval request nếu module đang bật cơ chế duyệt thay đổi.
  const response = await apiFetch(`${BASE_URL}/${id}`, {
    method: 'DELETE',
  });
  const payload = await handleResponse(response);
  return normalizeApprovalQueuePayload(payload) || payload;
};

export const checkDuplicateBanner = async (
  title: string,
  excludeId: string | null = null
): Promise<DuplicateBannerResponse> => {
  // Kiểm tra trùng tiêu đề qua endpoint chuyên dụng, không cần tải toàn bộ danh sách về client.
  const query = new URLSearchParams({
    title,
    ...(excludeId ? { excludeId } : {}),
  });
  const response = await apiFetch(`${BASE_URL}/check-duplicate?${query.toString()}`);
  const payload = await handleResponse(response);
  return payload?.data || payload;
};

export default {
  getBanners,
  createBanner,
  updateBanner,
  deleteBanner,
  checkDuplicateBanner,
};
