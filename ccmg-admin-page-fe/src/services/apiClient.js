// API client - xử lý tất cả các request tới backend
import { toast } from 'react-toastify';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:4000';
const LOGIN_PATH = '/login';
const AUTH_LOGIN_PATH = '/api/auth/login';
const AUTH_REFRESH_PATH = '/api/auth/refresh';

// Cờ tránh nhiều toast khi session hết hạn
let isRedirecting = false;

// Kiểm tra path login linh hoạt để tránh false-negative khi có dấu "/" cuối.
const isLoginPath = () => /^\/login\/?$/.test(window.location.pathname);

// Chuẩn hóa URL request về pathname để kiểm tra đúng endpoint auth.
const toRequestPathname = (url = '') => {
  const rawUrl = String(url || '').trim();
  if (!rawUrl) return '';
  try {
    return new URL(rawUrl, API_BASE_URL).pathname;
  } catch (_) {
    return rawUrl;
  }
};

// Xác định request đăng nhập để không refresh đệ quy trên chính luồng auth ban đầu.
const isLoginRequest = (url = '') => toRequestPathname(url) === AUTH_LOGIN_PATH;

// Xác định request refresh token để xử lý phiên hết hạn dứt điểm khi refresh trả 401.
const isRefreshRequest = (url = '') => toRequestPathname(url) === AUTH_REFRESH_PATH;

// Promise dùng chung để tránh spam refresh khi nhiều request bị 401 cùng lúc
let refreshPromise = null;

// Hàm xử lý phiên hết hạn (chỉ chạy 1 lần)
const handleSessionExpired = () => {
  // Bỏ qua nếu đang ở trang login hoặc đã redirect
  if (isRedirecting || isLoginPath()) return;
  isRedirecting = true;

  // Phát sự kiện để các context có thể xóa trạng thái đăng nhập cục bộ nếu cần.
  window.dispatchEvent(new CustomEvent('auth:session-expired'));

  toast.error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', {
    autoClose: 1200,
  });

  // Điều hướng ngay để chặn chuỗi request 401 tiếp tục phát sinh trên trang hiện tại.
  setTimeout(() => {
    if (!isLoginPath()) {
      window.location.replace(LOGIN_PATH);
    }
  }, 50);
};

// Refresh token dùng chung để tránh nhiều request trùng lúc
const refreshToken = async () => {
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_BASE_URL}${AUTH_REFRESH_PATH}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
    })
      .then((res) => {
        if (!res.ok) {
          const error = new Error('Refresh token thất bại');
          error.status = res.status;
          throw error;
        }
        return true;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
};

// Hàm fetch chính - tự động thêm headers và xử lý refresh token
export const apiFetch = async (url, options = {}) => {
  const headers = new Headers(options.headers || {});

  // Tự động set Content-Type nếu gửi JSON
  const hasJsonBody =
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has('Content-Type');

  if (hasJsonBody) {
    headers.set('Content-Type', 'application/json');
  }

  const requestOptions = {
    ...options,
    headers,
    credentials: 'include', // Gửi kèm cookie
  };

  const response = await fetch(`${API_BASE_URL}${url}`, requestOptions);

  // Nếu refresh endpoint trả 401 thì phiên đã hết hạn hoàn toàn -> chuyển login ngay.
  if (response.status === 401 && isRefreshRequest(url)) {
    handleSessionExpired();
    return response;
  }

  // Nếu bị 401 (hết token) thì thử refresh token
  if (response.status === 401 && !options._retry && !isLoginRequest(url) && !isRefreshRequest(url)) {
    try {
      await refreshToken();
      // Chỉ retry đúng 1 lần để tránh lặp vô hạn khi backend từ chối phiên.
      return apiFetch(url, { ...options, _retry: true });
    } catch (error) {
      console.error('Refresh token thất bại:', error);
      // Khi refresh bị từ chối xác thực thì kết thúc phiên và điều hướng đăng nhập.
      if (error?.status === 401 || error?.status === 403) {
        handleSessionExpired();
      }
      return response;
    }
  }

  return response;
};

// Parse response body thành JSON
const parseResponseBody = async (response) => {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return { message: text || 'Lỗi không xác định' };
  }
};

// Xử lý response - throw error nếu không ok
export const handleResponse = async (response) => {
  const data = await parseResponseBody(response);

  if (!response.ok) {
    const message = data.message || `HTTP ${response.status}: ${response.statusText}`;
    const error = new Error(message);
    if (data.details) {
      error.details = data.details;
    }
    throw error;
  }

  return data;
};

export default {
  apiFetch,
  handleResponse,
};
