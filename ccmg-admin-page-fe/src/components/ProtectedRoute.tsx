import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth, useAuthLoading } from '../context/authContextState';
import RouteLoading from './common/RouteLoading';

type ProtectedRouteProps = {
  children: React.ReactNode;
};

const ProtectedRoute = ({ children }: ProtectedRouteProps) => {
  const { isAuthenticated } = useAuth();
  const isLoading = useAuthLoading();
  const location = useLocation();

  // Chờ AuthContext khôi phục phiên trước khi quyết định redirect.
  if (isLoading) {
    return <RouteLoading />;
  }

  // Người dùng chưa đăng nhập được đưa về login và giữ lại trang đích ban đầu.
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};

export default ProtectedRoute;
