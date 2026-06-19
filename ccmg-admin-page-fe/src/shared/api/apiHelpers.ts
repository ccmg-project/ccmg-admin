import { apiFetch, handleResponse } from '../../services/apiClient';
import type { ApiResponse } from '../types/api';

export type QueryParams = Record<string, string | number | boolean | null | undefined>;
export type PlainPayload = Record<string, unknown>;

type DownloadFileOptions = {
  fallbackFileName: string;
};

// Tạm dừng một khoảng thời gian để các luồng polling không gọi API liên tục.
export const wait = (ms: number): Promise<void> => new Promise((resolve) => {
  window.setTimeout(resolve, ms);
});

// Đưa trạng thái job về chữ thường để các service xử lý thống nhất dữ liệu từ backend.
export const normalizeAsyncJobStatus = (value: unknown) => String(value || '').trim().toLowerCase();

// Lấy phần data chuẩn từ response, vẫn tương thích với các endpoint cũ trả dữ liệu trực tiếp.
export const unwrapResponseData = <T>(payload: ApiResponse<T> | T): T => (
  (payload as ApiResponse<T>)?.data ?? (payload as T)
);

// Lấy message lỗi an toàn khi catch nhận unknown thay vì Error chuẩn.
export const getErrorMessage = (error: unknown, fallbackMessage: string) => (
  error instanceof Error ? error.message : fallbackMessage
);

// Tạo query string từ object và loại bỏ field rỗng để không gửi filter không hợp lệ lên backend.
export const toQueryString = (query: QueryParams = {}) => {
  const params = new URLSearchParams();

  Object.entries(query).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    params.set(key, String(value));
  });

  const serialized = params.toString();
  return serialized ? `?${serialized}` : '';
};

// Loại bỏ field rỗng trước khi gửi body để khớp DTO và tránh lỗi forbidNonWhitelisted.
export const compactPayload = (payload: PlainPayload = {}) => Object.entries(payload).reduce<PlainPayload>(
  (result, [key, value]) => {
    if (value === undefined || value === null || value === '') return result;
    result[key] = value;
    return result;
  },
  {},
);

// Đọc tên file từ content-disposition, ưu tiên filename* UTF-8 theo chuẩn RFC 5987.
const getFileNameFromContentDisposition = (value: string | null) => {
  if (!value) return '';

  const utf8Match = value.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    return decodeURIComponent(utf8Match[1]);
  }

  const plainMatch = value.match(/filename="?([^";]+)"?/i);
  return plainMatch?.[1] || '';
};

// Tải file nhị phân từ API bằng object URL để giữ người dùng ở lại màn hình hiện tại.
export const downloadFileFromApi = async (
  url: string,
  { fallbackFileName }: DownloadFileOptions,
) => {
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
