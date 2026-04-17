// API client - xử lý tất cả các request tới backend
import { toast } from 'react-toastify';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:4000';

// Cờ tránh nhiều toast khi session hết hạn
let isRedirecting = false;

// Kiểm tra path login linh hoạt để tránh false-negative khi có dấu "/" cuối.
const isLoginPath = () => /^\/login\/?$/.test(window.location.pathname);

// Promise dùng chung để tránh spam refresh khi nhiều request bị 401 cùng lúc
let refreshPromise = null;

// Hàm xử lý phiên hết hạn (chỉ chạy 1 lần)
const handleSessionExpired = () => {
  // Bỏ qua nếu đang ở trang login hoặc đã redirect
  if (isRedirecting || isLoginPath()) return;
  isRedirecting = true;

  toast.error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', {
    autoClose: 2000,
    onClose: () => {
      // Dùng replace để không tạo thêm lịch sử và tránh cảm giác "back rồi forward".
      if (!isLoginPath()) {
        window.location.replace('/login');
      }
    },
  });
};

// Refresh token dùng chung để tránh nhiều request trùng lúc
const refreshToken = async () => {
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_BASE_URL}/api/auth/refresh`, {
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

  const response = await fetch(`${API_BASE_URL}${url}`, {
    ...options,
    headers,
    credentials: 'include', // Gửi kèm cookie
  });

  // Nếu bị 401 (hết token) thì thử refresh token
  if (response.status === 401 && !options._retry && !url.includes('/auth/login') && !url.includes('/auth/refresh')) {
    options._retry = true;
    try {
      await refreshToken();
      return apiFetch(url, options);
    } catch (error) {
      console.error('Refresh token thất bại:', error);
      // Refresh thất bại -> phiên hết hạn
      handleSessionExpired();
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
