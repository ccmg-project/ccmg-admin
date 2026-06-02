// Context quản lý đăng nhập - lưu thông tin user và trạng thái auth
import React, {
    createContext,
    useContext,
    useState,
    useEffect,
    useMemo,
    useCallback,
} from 'react';
import { login as loginApi, logout as logoutApi, getCurrentUser } from '../services/authApi';

const AuthContext = createContext(null);
const AuthLoadingContext = createContext(true);

let authBootstrapPromise = null;

const fetchCurrentUserOnce = async () => {
    if (!authBootstrapPromise) {
        authBootstrapPromise = getCurrentUser().finally(() => {
            authBootstrapPromise = null;
        });
    }
    return authBootstrapPromise;
};

// Hook để lấy auth context - dùng ở bất kỳ component nào cần
export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within AuthProvider');
    }
    return context;
};

// Tách loading ra context riêng để các trang không cần loading (ví dụ login)
// không bị render lại khi chỉ thay đổi trạng thái bootstrap auth.
export const useAuthLoading = () => useContext(AuthLoadingContext);

export const AuthProvider = ({ children }) => {
    // Lưu path ngay thời điểm app mount để quyết định cách bootstrap phù hợp.
    const initialPath = window.location.pathname;
    const isInitialLoginPath = initialPath === '/login';

    const [user, setUser] = useState(null);
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [isLoading, setIsLoading] = useState(!isInitialLoginPath);

    // Khi app load lên thì check xem user đã đăng nhập chưa
    useEffect(() => {
        let isMounted = true;

        const bootstrapAuth = async () => {
            // Ở trang login: kiểm tra session theo kiểu "silent" để tránh
            // nháy giao diện do thay đổi loading toàn trang.
            if (isInitialLoginPath) {
                try {
                    const currentUser = await fetchCurrentUserOnce();
                    if (!isMounted) return;
                    setUser(currentUser);
                    setIsAuthenticated(true);
                } catch (error) {
                    // Không cần set lại state vì giá trị mặc định đã là guest.
                }
                return;
            }

            try {
                const currentUser = await fetchCurrentUserOnce();
                if (!isMounted) return;
                setUser(currentUser);
                setIsAuthenticated(true);
            } catch (error) {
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

    // Tự động logout nếu không hoạt động 30 phút
    useEffect(() => {
        let timeoutId;
        const IDLE_TIMEOUT = 30 * 60 * 1000;

        const resetTimer = () => {
            if (timeoutId) clearTimeout(timeoutId);
            if (isAuthenticated) {
                timeoutId = setTimeout(() => {
                    console.info('Tự động đăng xuất do không hoạt động.');
                    logout();
                }, IDLE_TIMEOUT);
            }
        };

        if (isAuthenticated) {
            // Theo dõi các sự kiện người dùng để reset timer
            const events = ['mousemove', 'keydown', 'click', 'scroll'];
            events.forEach(event => window.addEventListener(event, resetTimer));
            resetTimer();

            return () => {
                if (timeoutId) clearTimeout(timeoutId);
                events.forEach(event => window.removeEventListener(event, resetTimer));
            };
        }
    }, [isAuthenticated]);

    useEffect(() => {
        // Đồng bộ trạng thái auth khi interceptor phát hiện phiên hết hạn.
        const handleSessionExpired = () => {
            setUser(null);
            setIsAuthenticated(false);
        };

        window.addEventListener('auth:session-expired', handleSessionExpired);
        return () => window.removeEventListener('auth:session-expired', handleSessionExpired);
    }, []);

    // Kiểm tra trạng thái đăng nhập
    const checkAuth = useCallback(async () => {
        setIsLoading(true);
        try {
            const currentUser = await fetchCurrentUserOnce();
            setUser(currentUser);
            setIsAuthenticated(true);
        } catch (error) {
            setUser(null);
            setIsAuthenticated(false);
        } finally {
            setIsLoading(false);
        }
    }, []);

    // Đăng nhập
    const login = useCallback(async (username, password) => {
        const response = await loginApi(username, password);
        const userData = response?.data?.user || response;
        setUser(userData);
        setIsAuthenticated(true);
        return userData;
    }, []);

    // Đăng xuất
    const logout = useCallback(async () => {
        try {
            await logoutApi();
        } catch (error) {
            // Không cần log lỗi logout vì mục đích cuối cùng vẫn là xóa state
        } finally {
            setUser(null);
            setIsAuthenticated(false);
        }
    }, []);

    const value = useMemo(() => ({
        user,
        isAuthenticated,
        login,
        logout,
        checkAuth,
    }), [user, isAuthenticated, login, logout, checkAuth]);

    return (
        <AuthLoadingContext.Provider value={isLoading}>
            <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
        </AuthLoadingContext.Provider>
    );
};
