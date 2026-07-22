import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth, useAuthLoading } from '../context/authContextState';
import RouteLoading from './common/RouteLoading';

type RoleBasedRouteProps = {
  children: React.ReactNode;
  allowedRoles: string[];
};

// Chuẩn hóa roles từ AuthContext để tránh lỗi khi backend trả về thiếu dữ liệu.
const getUserRoles = (user: { roles?: string[] } | null | undefined) => (
  Array.isArray(user?.roles) ? user.roles : []
);

const RoleBasedRoute = ({ children, allowedRoles }: RoleBasedRouteProps) => {
  const { user, isAuthenticated } = useAuth();
  const isLoading = useAuthLoading();
  const location = useLocation();

  // Không render trang khi trạng thái auth chưa sẵn sàng.
  if (isLoading) {
    return <RouteLoading />;
  }

  // Giữ lại URL đích để có thể quay về sau khi đăng nhập.
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  const userRoles = getUserRoles(user);
  const hasPermission = userRoles.some((role) => allowedRoles.includes(role));

  if (!hasPermission) {
    // Nhóm law luôn quay về trang câu hỏi nếu truy cập nhầm màn hình ngoài phạm vi.
    if (userRoles.includes('law') && location.pathname !== '/questions') {
      return <Navigate to="/questions" replace />;
    }

    return (
      <div
        className="d-flex justify-content-center align-items-center min-vh-100 flex-column bg-light"
        style={{ marginLeft: 'var(--sidebar-width)' }}
      >
        <h3 className="text-danger mb-3">Truy cập bị từ chối</h3>
        <p className="text-muted">Bạn không có quyền truy cập vào trang này.</p>
      </div>
    );
  }

  return <>{children}</>;
};

export default RoleBasedRoute;
