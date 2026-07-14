import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Form, Input, Button } from 'antd';
import { UserOutlined, LockOutlined } from '@ant-design/icons';
import { useAuth } from '../../../context/AuthContext';
import './LoginPage.css';

type LoginFormValues = {
  username: string;
  password: string;
};

const LoginPage = () => {
  const navigate = useNavigate();
  const location = useLocation() as { state?: { from?: { pathname?: string } } };
  const { login, isAuthenticated } = useAuth();
  const [isLoading, setIsLoading] = useState(false);

  const from = location.state?.from?.pathname || '/questions';

  useEffect(() => {
    if (isAuthenticated) {
      navigate(from, { replace: true });
    }
  }, [isAuthenticated, navigate, from]);

  // Xử lý sự kiện đăng nhập khi Form hợp lệ
  const onFinish = async (values: LoginFormValues) => {
    setIsLoading(true);
    try {
      await login(values.username, values.password);
      toast.success('Đăng nhập thành công!');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Đăng nhập thất bại';
      toast.error(message || 'Đăng nhập thất bại');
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
                <path
                  d="M12 2L3 7V12C3 17.5228 6.96305 22.1524 12 23.4912C17.037 22.1524 21 17.5228 21 12V7L12 2Z"
                  fill="var(--color-primary-dark)"
                />
                <path
                  d="M12 6C12.5523 6 13 6.44772 13 7V11C13 11.5523 12.5523 12 12 12C11.4477 12 11 11.5523 11 11V7C11 6.44772 11.4477 6 12 6Z"
                  fill="white"
                />
                <circle cx="12" cy="15" r="1" fill="white" />
              </svg>
            </div>
            <h1>CCMG Admin Page</h1>
            <p>Đăng nhập để quản lý hệ thống</p>
          </div>

          <Form
            name="admin_login"
            className="login-form"
            layout="vertical"
            onFinish={onFinish}
            autoComplete="on"
            size="large"
          >
            {/* Trường Tên đăng nhập */}
            <Form.Item
              name="username"
              label="Tên đăng nhập"
              rules={[
                { required: true, message: 'Vui lòng nhập tên đăng nhập!' },
              ]}
            >
              <Input
                prefix={<UserOutlined style={{ color: '#6b7280' }} />}
                placeholder="admin"
                disabled={isLoading}
                autoComplete="username"
              />
            </Form.Item>

            {/* Trường Mật khẩu */}
            <Form.Item
              name="password"
              label="Mật khẩu"
              rules={[
                { required: true, message: 'Vui lòng nhập mật khẩu!' },
              ]}
            >
              <Input.Password
                prefix={<LockOutlined style={{ color: '#6b7280' }} />}
                placeholder="••••••"
                disabled={isLoading}
                autoComplete="current-password"
              />
            </Form.Item>

            {/* Nút Submit chuẩn AntD */}
            <Form.Item style={{ marginTop: '24px', marginBottom: 0 }}>
              <Button
                type="primary"
                htmlType="submit"
                loading={isLoading}
                block
              >
                Đăng nhập
              </Button>
            </Form.Item>
          </Form>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
