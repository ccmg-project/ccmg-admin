// Trang đăng nhập admin
import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { toast } from 'react-toastify';
import { useAuth } from '../../../context/AuthContext';
import './LoginPage.css';

const LoginPage = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const { login, isAuthenticated } = useAuth();
    const [isLoading, setIsLoading] = useState(false);
    // Quản lý trạng thái hiển thị mật khẩu để người dùng chủ động kiểm tra dữ liệu nhập.
    const [isPasswordVisible, setIsPasswordVisible] = useState(false);

    const {
        register,
        handleSubmit,
        formState: { errors },
    } = useForm();

    // Nếu đã đăng nhập rồi thì redirect về trang trước
    const from = location.state?.from?.pathname || '/questions';

    useEffect(() => {
        if (isAuthenticated) {
            navigate(from, { replace: true });
        }
    }, [isAuthenticated, navigate, from]);

    // Xử lý đăng nhập
    const onSubmit = async (data) => {
        setIsLoading(true);
        try {
            await login(data.username, data.password);
            toast.success('Đăng nhập thành công!');
            // Điều hướng được xử lý tập trung trong useEffect theo isAuthenticated
            // để tránh navigate hai lần liên tiếp.
        } catch (error) {
            toast.error(error.message || 'Đăng nhập thất bại');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="login-page">
            <div className="login-container">
                <div className="login-card">
                    <div className="login-header">
                        <div className="login-logo">
                            <svg width="50" height="50" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <path d="M12 2L3 7V12C3 17.5228 6.96305 22.1524 12 23.4912C17.037 22.1524 21 17.5228 21 12V7L12 2Z" fill="var(--color-primary-dark)" />
                                <path d="M12 6C12.5523 6 13 6.44772 13 7V11C13 11.5523 12.5523 12 12 12C11.4477 12 11 11.5523 11 11V7C11 6.44772 11.4477 6 12 6Z" fill="white" />
                                <circle cx="12" cy="15" r="1" fill="white" />
                            </svg>
                        </div>
                        <h1>CCMG Admin</h1>
                        <p>Đăng nhập để quản lý hệ thống</p>
                    </div>

                    {/* Bật autocomplete đúng chuẩn field để trình duyệt điền ổn định, tránh nháy lại form */}
                    <form onSubmit={handleSubmit(onSubmit)} className="login-form" autoComplete="on">
                        <div className="form-group">
                            <label htmlFor="username">Tên đăng nhập</label>
                            <div className="input-with-icon">
                                <span className="input-icon">
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#6b7280" strokeWidth="2">
                                        <path d="M20 21V19C20 17.9391 19.5786 16.9217 18.8284 16.1716C18.0783 15.4214 17.0609 15 16 15H8C6.93913 15 5.92172 15.4214 5.17157 16.1716C4.42143 16.9217 4 17.9391 4 19V21" strokeLinecap="round" strokeLinejoin="round" />
                                        <circle cx="12" cy="7" r="4" strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                </span>
                                <input
                                    id="username"
                                    type="text"
                                    autoComplete="username"
                                    className={`form-control ${errors.username ? 'is-invalid' : ''}`}
                                    {...register('username', { required: 'Vui lòng nhập tên đăng nhập' })}
                                    disabled={isLoading}
                                    placeholder="username"
                                />
                            </div>
                            {errors.username && (
                                <div className="invalid-feedback">{errors.username.message}</div>
                            )}
                        </div>

                        <div className="form-group">
                            <label htmlFor="password">Mật khẩu</label>
                            <div className="input-with-icon">
                                <span className="input-icon">
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#6b7280" strokeWidth="2">
                                        <path d="M19 11H5C3.89543 11 3 11.8954 3 13V20C3 21.1046 3.89543 22 5 22H19C20.1046 22 21 21.1046 21 20V13C21 11.8954 20.1046 11 19 11Z" strokeLinecap="round" strokeLinejoin="round" />
                                        <path d="M7 11V7C7 5.67392 7.52678 4.40215 8.46447 3.46447C9.40215 2.52678 10.6739 2 12 2C13.3261 2 14.5979 2.52678 15.5355 3.46447C16.4732 4.40215 17 5.67392 17 7V11" strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                </span>
                                <input
                                    id="password"
                                    type={isPasswordVisible ? 'text' : 'password'}
                                    autoComplete="current-password"
                                    className={`form-control password-input ${errors.password ? 'is-invalid' : ''}`}
                                    {...register('password', { required: 'Vui lòng nhập mật khẩu' })}
                                    disabled={isLoading}
                                    placeholder="••••••"
                                />
                                {/* Nút con mắt dùng type=button để không kích hoạt submit form. */}
                                <button
                                    type="button"
                                    className="password-visibility-toggle"
                                    onClick={() => setIsPasswordVisible((currentValue) => !currentValue)}
                                    aria-label={isPasswordVisible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                                    title={isPasswordVisible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                                    disabled={isLoading}
                                >
                                    {isPasswordVisible ? (
                                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                            <path d="M17.94 17.94C16.17 19.24 14.14 20 12 20C7 20 2.73 15.89 1 12C1.69 10.57 2.6 9.26 3.69 8.11" strokeLinecap="round" strokeLinejoin="round" />
                                            <path d="M9.9 4.24C10.58 4.08 11.28 4 12 4C17 4 21.27 8.11 23 12C22.48 13.14 21.79 14.21 20.95 15.15" strokeLinecap="round" strokeLinejoin="round" />
                                            <path d="M14.12 14.12C13.56 14.68 12.8 15 12 15C10.34 15 9 13.66 9 12C9 11.2 9.32 10.44 9.88 9.88" strokeLinecap="round" strokeLinejoin="round" />
                                            <path d="M1 1L23 23" strokeLinecap="round" strokeLinejoin="round" />
                                        </svg>
                                    ) : (
                                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                            <path d="M1 12C2.73 8.11 7 4 12 4C17 4 21.27 8.11 23 12C21.27 15.89 17 20 12 20C7 20 2.73 15.89 1 12Z" strokeLinecap="round" strokeLinejoin="round" />
                                            <circle cx="12" cy="12" r="3" />
                                        </svg>
                                    )}
                                </button>
                            </div>
                            {errors.password && (
                                <div className="invalid-feedback">{errors.password.message}</div>
                            )}
                        </div>

                        <button type="submit" className="btn btn-primary w-100" disabled={isLoading}>
                            {isLoading ? 'Đang đăng nhập...' : 'Đăng nhập'}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
};

export default LoginPage;
