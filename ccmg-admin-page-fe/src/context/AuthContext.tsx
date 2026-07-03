import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { getCurrentUser, login as loginApi, logout as logoutApi } from 'features/auth/api/authApi';

export type AdminUser = {
  id?: string | number;
  username: string;
  displayName: string;
  email?: string;
  name?: string;
  roles: string[];
  [key: string]: unknown;
};

type AuthContextValue = {
  user: AdminUser | null;
  isAuthenticated: boolean;
  login: (username: string, password: string) => Promise<AdminUser>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
};

type AuthProviderProps = {
  children: ReactNode;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const AuthLoadingContext = createContext<boolean>(true);

let authBootstrapPromise: Promise<AdminUser> | null = null;

const fetchCurrentUserOnce = async () => {
  // Gom các request bootstrap auth đồng thời về một promise để tránh gọi /me lặp.
  if (!authBootstrapPromise) {
    authBootstrapPromise = getCurrentUser().finally(() => {
      authBootstrapPromise = null;
    });
  }

  return authBootstrapPromise;
};

const normalizeAdminUser = (rawUser: Partial<AdminUser> = {}): AdminUser => {
  // Chuẩn hóa user để UI không phụ thuộc backend trả đủ username/displayName/roles.
  const roles = Array.isArray(rawUser.roles) && rawUser.roles.length > 0
    ? rawUser.roles.map((role) => String(role))
    : ['admin'];

  return {
    ...rawUser,
    username: rawUser.username || rawUser.email || rawUser.name || '',
    displayName: rawUser.displayName || rawUser.name || rawUser.email || 'Admin',
    roles,
  };
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

export const useAuthLoading = () => useContext(AuthLoadingContext);

export const AuthProvider = ({ children }: AuthProviderProps) => {
  const initialPath = window.location.pathname;
  const isInitialLoginPath = initialPath === '/login';

  const [user, setUser] = useState<AdminUser | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(!isInitialLoginPath);

  const checkAuth = useCallback(async () => {
    // Đồng bộ lại phiên hiện tại khi route hoặc component cần kiểm tra thủ công.
    setIsLoading(true);
    try {
      const currentUser = await fetchCurrentUserOnce();
      setUser(normalizeAdminUser(currentUser));
      setIsAuthenticated(true);
    } catch {
      setUser(null);
      setIsAuthenticated(false);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    // API có thể trả user trong data.user hoặc trả trực tiếp user tùy phiên bản backend.
    const response = await loginApi(username, password);
    const userData = response?.data?.user || response;
    const normalizedUser = normalizeAdminUser(userData);
    setUser(normalizedUser);
    setIsAuthenticated(true);
    return normalizedUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutApi();
    } catch {
      // Trạng thái FE vẫn cần được xóa ngay cả khi request logout thất bại.
    } finally {
      setUser(null);
      setIsAuthenticated(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    const bootstrapAuth = async () => {
      if (isInitialLoginPath) {
        try {
          const currentUser = await fetchCurrentUserOnce();
          if (!isMounted) return;
          setUser(normalizeAdminUser(currentUser));
          setIsAuthenticated(true);
        } catch {
          // Trang login giữ trạng thái guest mặc định nếu không có session hợp lệ.
        }
        return;
      }

      try {
        const currentUser = await fetchCurrentUserOnce();
        if (!isMounted) return;
        setUser(normalizeAdminUser(currentUser));
        setIsAuthenticated(true);
      } catch {
        if (!isMounted) return;
        setUser(null);
        setIsAuthenticated(false);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    bootstrapAuth();

    return () => {
      isMounted = false;
    };
  }, [isInitialLoginPath]);

  useEffect(() => {
    // Tự động đăng xuất sau 30 phút không hoạt động để giảm rủi ro phiên admin bị bỏ quên.
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const idleTimeoutMs = 30 * 60 * 1000;

    const resetTimer = () => {
      if (timeoutId) clearTimeout(timeoutId);
      if (isAuthenticated) {
        timeoutId = setTimeout(() => {
          console.info('Tự động đăng xuất do không hoạt động.');
          logout();
        }, idleTimeoutMs);
      }
    };

    if (!isAuthenticated) return undefined;

    const events = ['mousemove', 'keydown', 'click', 'scroll'];
    events.forEach((eventName) => window.addEventListener(eventName, resetTimer));
    resetTimer();

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
      events.forEach((eventName) => window.removeEventListener(eventName, resetTimer));
    };
  }, [isAuthenticated, logout]);

  useEffect(() => {
    // Interceptor phát event này khi refresh token hết hạn để context cập nhật ngay.
    const handleSessionExpired = () => {
      setUser(null);
      setIsAuthenticated(false);
    };

    window.addEventListener('auth:session-expired', handleSessionExpired);
    return () => window.removeEventListener('auth:session-expired', handleSessionExpired);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated,
      login,
      logout,
      checkAuth,
    }),
    [user, isAuthenticated, login, logout, checkAuth]
  );

  return (
    <AuthLoadingContext.Provider value={isLoading}>
      <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
    </AuthLoadingContext.Provider>
  );
};
