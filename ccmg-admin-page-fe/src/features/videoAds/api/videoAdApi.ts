import { apiFetch, handleResponse } from 'shared/api/apiClient';
import { validateApi } from 'shared/api/validate';
import { videoAdListSchema } from './videoAdSchemas';
import type { VideoAdApprovalResponse, VideoAdItem } from '../types';

const BASE_URL = '/v1/video-ads';

type DuplicateVideoAdResponse = {
  exists?: boolean;
  [key: string]: unknown;
};

type ApiRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is ApiRecord => (
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)
);

const sanitizeFormData = (formData: FormData): FormData => {
  // Chỉ gửi field có giá trị để backend không nhận chuỗi rỗng ở các validator URL/ngày.
  const sanitizedFormData = new FormData();
  formData.forEach((value, key) => {
    if (value === '') return;
    sanitizedFormData.append(key, value);
  });
  return sanitizedFormData;
};

const normalizeApprovalQueuePayload = (payload: unknown): VideoAdApprovalResponse | null => {
  // Chuẩn hóa response chờ duyệt để UI không cần biết chi tiết format backend.
  if (!isRecord(payload)) return null;
  const request = isRecord(payload.approvalRequest) ? payload.approvalRequest : (isRecord(payload.data) ? payload.data : null);
  const requestId = request?.requestId;
  const status = request?.status;

  if (!requestId || !status) return null;

  return {
    queued: true,
    message: typeof payload.message === 'string' ? payload.message : 'Đã gửi yêu cầu chờ duyệt.',
    request,
    data: payload.data || null,
  };
};

export const getVideoAds = async (): Promise<VideoAdItem[]> => {
  // API list được ép về mảng thuần để các trang không phải xử lý nhiều shape response.
  const response = await apiFetch(BASE_URL);
  const payload = await handleResponse(response);
  const list = Array.isArray(payload?.data) ? payload.data : [];
  return validateApi(videoAdListSchema, list, 'videoAds.getVideoAds') as VideoAdItem[];
};

export const createVideoAd = async (formData: FormData): Promise<VideoAdApprovalResponse> => {
  // Tạo video ad bằng multipart để backend nhận file trong field "video".
  const response = await apiFetch(BASE_URL, {
    method: 'POST',
    body: sanitizeFormData(formData),
  });
  const payload = await handleResponse(response);
  return normalizeApprovalQueuePayload(payload) || payload;
};

export const updateVideoAd = async (
  id: string,
  formData: FormData
): Promise<VideoAdApprovalResponse> => {
  // Cập nhật metadata và file video trong cùng multipart request khi cần thay file.
  const response = await apiFetch(`${BASE_URL}/${id}`, {
    method: 'PATCH',
    body: sanitizeFormData(formData),
  });
  const payload = await handleResponse(response);
  return normalizeApprovalQueuePayload(payload) || payload;
};

export const deleteVideoAd = async (id: string): Promise<VideoAdApprovalResponse> => {
  // Xóa có thể trả approval request nếu hệ thống yêu cầu duyệt thay đổi.
  const response = await apiFetch(`${BASE_URL}/${id}`, {
    method: 'DELETE',
  });
  const payload = await handleResponse(response);
  return normalizeApprovalQueuePayload(payload) || payload;
};

export const checkDuplicateVideoAd = async (
  title: string,
  excludeId: string | null = null
): Promise<DuplicateVideoAdResponse> => {
  // Endpoint chuyên dụng giúp kiểm tra trùng tiêu đề theo thời gian thực.
  const query = new URLSearchParams({
    title,
    ...(excludeId ? { excludeId } : {}),
  });
  const response = await apiFetch(`${BASE_URL}/check-duplicate?${query.toString()}`);
  const payload = await handleResponse(response);
  return payload?.data || payload;
};

export default {
  getVideoAds,
  createVideoAd,
  updateVideoAd,
  deleteVideoAd,
  checkDuplicateVideoAd,
};
