import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const RoleBasedRoute = ({ children, allowedRoles }) => {
    const { user, isAuthenticated, isLoading } = useAuth();
    const location = useLocation();

    // Check auth logic as per ProtectedRoute
    if (isLoading) {
        return (
            <div className="d-flex justify-content-center align-items-center min-vh-100">
                <div className="spinner-border text-primary" role="status">
                    <span className="visually-hidden">Loading...</span>
                </div>
            </div>
        );
    }

    if (!isAuthenticated) {
        return <Navigate to="/login" state={{ from: location }} replace />;
    }

    // Role check
    const userRoles = user?.roles || [];
    const hasPermission = userRoles.some((role) => allowedRoles.includes(role));

    if (!hasPermission) {
        // Redirect to a safe default page if unauthorized
        // If they are just 'law', send them back to the questions page (unless they are already there to avoid loop)
        if (userRoles.includes('law') && location.pathname !== '/questions') {
            return <Navigate to="/questions" replace />;
        }

        // Generic fallback
        return (
            <div className="d-flex justify-content-center align-items-center min-vh-100 flex-column bg-light" style={{ marginLeft: 'var(--sidebar-width)' }}>
                <h3 className="text-danger mb-3">Truy cập bị từ chối</h3>
                <p className="text-muted">Bạn không có quyền truy cập vào trang này.</p>
            </div>
        );
    }

    return children;
};

export default RoleBasedRoute;
