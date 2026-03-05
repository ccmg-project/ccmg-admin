// Context quản lý đăng nhập - lưu thông tin user và trạng thái auth
import React, { createContext, useContext, useState, useEffect } from 'react';
import { login as loginApi, logout as logoutApi, getCurrentUser } from '../services/authApi';

const AuthContext = createContext(null);

// Hook để lấy auth context - dùng ở bất kỳ component nào cần
export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within AuthProvider');
    }
    return context;
};

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [isLoading, setIsLoading] = useState(true);

    // Khi app load lên thì check xem user đã đăng nhập chưa
    useEffect(() => {
        checkAuth();
    }, []);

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

    // Kiểm tra trạng thái đăng nhập
    const checkAuth = async () => {
        try {
            const currentUser = await getCurrentUser();
            setUser(currentUser);
            setIsAuthenticated(true);
        } catch (error) {
            setUser(null);
            setIsAuthenticated(false);
        } finally {
            setIsLoading(false);
        }
    };

    // Đăng nhập
    const login = async (username, password) => {
        const response = await loginApi(username, password);
        const userData = response?.data?.user || response;
        setUser(userData);
        setIsAuthenticated(true);
        return userData;
    };

    // Đăng xuất
    const logout = async () => {
        try {
            await logoutApi();
        } catch (error) {
            // Không cần log lỗi logout vì mục đích cuối cùng vẫn là xóa state
        } finally {
            setUser(null);
            setIsAuthenticated(false);
        }
    };

    const value = {
        user,
        isAuthenticated,
        isLoading,
        login,
        logout,
        checkAuth,
    };

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
