import { toast } from 'react-toastify';
import { getAppConfig } from 'config/runtimeConfig';

type ParsedApiPayload = ReturnType<typeof JSON.parse>;

type ApiFetchOptions = RequestInit & {
  _retry?: boolean;
};

type TokenPayload = {
  accessToken?: unknown;
  refreshToken?: unknown;
  data?: TokenPayload;
  tokens?: TokenPayload;
  message?: string | string[];
};

type ApiError = Error & {
  status?: number;
  details?: unknown;
};

const API_BASE_URL = getAppConfig('VITE_API_URL', 'http://localhost:4000');
const LOGIN_PATH = '/login';
const AUTH_LOGIN_PATH = '/v1/admin/auth/login';
const AUTH_REFRESH_PATH = '/v1/admin/auth/refresh';
const ACCESS_TOKEN_STORAGE_KEY = 'ccmg_admin_access_token';
const REFRESH_TOKEN_STORAGE_KEY = 'ccmg_admin_refresh_token';

let isRedirecting = false;
let refreshPromise: Promise<boolean> | null = null;

export const getStoredAccessToken = () => localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY) || '';
export const getStoredRefreshToken = () => localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY) || '';

// Lưu token để hỗ trợ cả cookie auth của BE mới và luồng bearer token cũ còn tồn tại.
export const storeAuthTokens = (tokens: unknown = {}) => {
  const tokenRecord = isTokenPayload(tokens) ? tokens : {};
  const accessToken = String(tokenRecord.accessToken || '').trim();
  const refreshToken = String(tokenRecord.refreshToken || '').trim();

  if (accessToken) {
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, accessToken);
  }

  if (refreshToken) {
    localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, refreshToken);
  }
};

export const clearAuthTokens = () => {
  localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
  localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
};

const isLoginPath = () => /^\/login\/?$/.test(window.location.pathname);

// Chuẩn hóa URL thành pathname để so sánh được cả URL tuyệt đối và URL tương đối.
const toRequestPathname = (url = '') => {
  const rawUrl = String(url || '').trim();
  if (!rawUrl) return '';

  try {
    return new URL(rawUrl, API_BASE_URL).pathname;
  } catch {
    return rawUrl;
  }
};

const isLoginRequest = (url = '') => toRequestPathname(url) === AUTH_LOGIN_PATH;
const isRefreshRequest = (url = '') => toRequestPathname(url) === AUTH_REFRESH_PATH;

const isTokenPayload = (value: unknown): value is TokenPayload => (
  typeof value === 'object' && value !== null && !Array.isArray(value)
);

// Đọc body một lần duy nhất để tránh lỗi khi response không phải JSON hợp lệ.
const parseResponseBody = async (response: Response): Promise<ParsedApiPayload> => {
  const text = await response.text();

  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return { message: text || 'Lỗi không xác định' };
  }
};

const pickAuthTokens = (payload: TokenPayload): unknown => {
  const tokenSource = payload.data?.tokens || payload.tokens || payload.data || payload;
  return isTokenPayload(tokenSource) ? tokenSource : {};
};

// Xóa phiên local và điều hướng về login khi BE xác nhận refresh token không còn hợp lệ.
const handleSessionExpired = () => {
  if (isRedirecting || isLoginPath()) return;

  isRedirecting = true;
  clearAuthTokens();
  window.dispatchEvent(new CustomEvent('auth:session-expired'));

  toast.error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', {
    autoClose: 1200,
  });

  setTimeout(() => {
    if (!isLoginPath()) {
      window.location.replace(LOGIN_PATH);
    }
  }, 50);
};

// Gom các request refresh đồng thời về cùng một promise để tránh gọi refresh token lặp lại.
const refreshToken = async () => {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const currentRefreshToken = getStoredRefreshToken();
        const response = await fetch(`${API_BASE_URL}${AUTH_REFRESH_PATH}`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: currentRefreshToken ? JSON.stringify({ refreshToken: currentRefreshToken }) : undefined,
        });

        if (!response.ok) {
          const error = new Error('Refresh token thất bại') as ApiError;
          error.status = response.status;
          throw error;
        }

        const payload = await parseResponseBody(response);
        storeAuthTokens(pickAuthTokens(payload));
        return true;
      } finally {
        refreshPromise = null;
      }
    })();
  }

  return refreshPromise;
};

export const apiFetch = async (url: string, options: ApiFetchOptions = {}): Promise<Response> => {
  const headers = new Headers(options.headers || {});
  const hasJsonBody =
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has('Content-Type');

  if (hasJsonBody) {
    headers.set('Content-Type', 'application/json');
  }

  const accessToken = getStoredAccessToken();
  if (accessToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  const requestOptions: RequestInit = {
    ...options,
    headers,
    credentials: options.credentials || 'include',
    // Dữ liệu admin thay đổi qua approval/staging nên GET cần bỏ cache trình duyệt để nút refresh phản ánh trạng thái mới.
    cache: options.cache || (String(options.method || 'GET').toUpperCase() === 'GET' ? 'no-store' : undefined),
  };

  const response = await fetch(`${API_BASE_URL}${url}`, requestOptions);

  if (response.status === 401 && isRefreshRequest(url)) {
    handleSessionExpired();
    return response;
  }

  if (response.status === 401 && !options._retry && !isLoginRequest(url) && !isRefreshRequest(url)) {
    try {
      await refreshToken();
      return apiFetch(url, { ...options, _retry: true });
    } catch (error) {
      const refreshError = error as ApiError;
      console.error('Refresh token thất bại:', refreshError);
      if (refreshError?.status === 401 || refreshError?.status === 403) {
        handleSessionExpired();
      }
      return response;
    }
  }

  return response;
};

export const handleResponse = async <T = ParsedApiPayload>(response: Response): Promise<T> => {
  const data = await parseResponseBody(response);

  if (!response.ok) {
    const message = data.message || `HTTP ${response.status}: ${response.statusText}`;
    const error = new Error(Array.isArray(message) ? message.join(', ') : message) as ApiError;
    if (data.details) {
      error.details = data.details;
    }
    throw error;
  }

  return data as T;
};

export default {
  apiFetch,
  handleResponse,
  storeAuthTokens,
  clearAuthTokens,
  getStoredAccessToken,
  getStoredRefreshToken,
};
