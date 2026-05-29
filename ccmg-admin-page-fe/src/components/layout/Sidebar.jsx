// Sidebar điều hướng chính của admin
import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import './Sidebar.css';

// Các icon SVG cho menu
const IconDashboard = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
    </svg>
);

const IconExam = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="16" y1="13" x2="8" y2="13" />
        <line x1="16" y1="17" x2="8" y2="17" />
    </svg>
);

const IconBanner = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <polyline points="21 15 16 10 5 21" />
    </svg>
);

const IconVideo = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="5" width="15" height="14" rx="2" />
        <polygon points="10 9 14 12 10 15" />
        <line x1="19" y1="7" x2="21" y2="7" />
        <line x1="19" y1="17" x2="21" y2="17" />
    </svg>
);

const IconUsers = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
);

const IconLogout = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <polyline points="16 17 21 12 16 7" />
        <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
);

const IconBell = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
);

const IconBook = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    </svg>
);

const IconDictionary = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M4 5a3 3 0 0 1 3-3h11a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a3 3 0 0 0-3 3" />
        <path d="M8 7h8" />
        <path d="M8 11h8" />
        <path d="M8 15h5" />
    </svg>
);

const IconVolume = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
        <path d="M15.5 8.5a5 5 0 0 1 0 7" />
        <path d="M19 6a9 9 0 0 1 0 12" />
    </svg>
);

const IconShieldCheck = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <polyline points="9 12 11 14 15 10" />
    </svg>
);

const IconChevron = ({ direction = 'left' }) => (
    <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        style={{ transform: direction === 'right' ? 'rotate(180deg)' : 'none' }}
    >
        <polyline points="15 18 9 12 15 6" />
    </svg>
);

const IconSun = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="4" />
        <line x1="12" y1="2" x2="12" y2="4" />
        <line x1="12" y1="20" x2="12" y2="22" />
        <line x1="4.93" y1="4.93" x2="6.34" y2="6.34" />
        <line x1="17.66" y1="17.66" x2="19.07" y2="19.07" />
        <line x1="2" y1="12" x2="4" y2="12" />
        <line x1="20" y1="12" x2="22" y2="12" />
        <line x1="4.93" y1="19.07" x2="6.34" y2="17.66" />
        <line x1="17.66" y1="6.34" x2="19.07" y2="4.93" />
    </svg>
);

const IconMoon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z" />
    </svg>
);

// Danh sách menu
const navItems = [
    { path: '/questions', label: 'Quản lý câu hỏi', icon: <IconDashboard /> },
    { path: '/exams', label: 'Quản lý bộ đề', icon: <IconExam /> },
    { path: '/topics', label: 'Quản lý chủ đề', icon: <IconBook /> },
    { path: '/dictionaries', label: 'Quản lý từ điển', icon: <IconDictionary /> },
    { path: '/tts-abbreviations', label: 'Quản lý từ viết tắt', icon: <IconVolume /> },
    { path: '/banners', label: 'Quản lý Banner Ads', icon: <IconBanner /> },
    { path: '/video-ads', label: 'Quản lý Video Ads', icon: <IconVideo /> },
    { path: '/announcements', label: 'Tin tức & Thông báo', icon: <IconBell /> },
    { path: '/users', label: 'Quản lý người dùng', icon: <IconUsers /> },
    { path: '/approval-requests', label: 'Duyệt thay đổi', icon: <IconShieldCheck /> },
];

const Sidebar = ({ isOpen, onClose, theme = 'light', onToggleTheme = () => {} }) => {
    const { user, logout } = useAuth();
    const [isCollapsed, setIsCollapsed] = useState(false);
    const isDarkTheme = theme === 'dark';

    const handleLogout = async () => {
        await logout();
    };

    return (
        <aside className={`sidebar ${isCollapsed ? 'collapsed' : ''} ${isOpen ? 'mobile-open' : ''}`}>
            {/* Mobile Close Button */}
            <button
                className="mobile-close-btn"
                onClick={onClose}
                type="button"
            >
                <IconChevron direction="left" />
            </button>
            {/* Logo */}
            <div className="sidebar-header">
                <div className="logo-container">
                    <span className="logo-text">CCMG Admin</span>
                </div>
            </div>

            {/* Menu điều hướng */}
            <nav className="sidebar-nav">
                {navItems
                    .filter((item) => {
                        const userRoles = user?.roles || [];
                        const isAdmin = userRoles.includes('admin');
                        if (isAdmin) return true;

                        const isLaw = userRoles.includes('law');
                        if (isLaw) {
                            return ['/questions', '/exams', '/topics', '/dictionaries', '/tts-abbreviations'].includes(item.path);
                        }

                        return false;
                    })
                    .map((item) => (
                        <NavLink
                            key={item.path}
                            to={item.path}
                            className={({ isActive }) =>
                                `nav-item ${isActive ? 'active' : ''} ${item.highlight ? 'highlight' : ''}`
                            }
                            end={item.path === '/questions'}
                        >
                            <span className="nav-icon">{item.icon}</span>
                            <span className="nav-label">{item.label}</span>
                        </NavLink>
                    ))}
            </nav>

            {/* Nút thu gọn/mở rộng */}
            <button
                className="collapse-toggle"
                onClick={() => setIsCollapsed(!isCollapsed)}
                title={isCollapsed ? 'Mở rộng' : 'Thu gọn'}
            >
                <IconChevron direction={isCollapsed ? 'right' : 'left'} />
            </button>

            {/* Thông tin user và đăng xuất */}
            <div className="sidebar-footer">
                <div className="user-profile">
                    <div className="user-avatar">
                        {user?.displayName?.[0]?.toUpperCase() || user?.username?.[0]?.toUpperCase() || 'U'}
                    </div>
                    <div className="sidebar-user-info">
                        <span className="sidebar-user-name">{user?.displayName || user?.username || 'User'}</span>
                        <span className="user-role">
                            {user?.roles?.includes('admin') ? 'ADMIN' : user?.roles?.includes('law') ? 'LAW' : 'USER'}
                        </span>
                    </div>
                </div>
                <div className="sidebar-footer-actions">
                    <button
                        className="sidebar-theme-btn"
                        onClick={onToggleTheme}
                        title={isDarkTheme ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
                        type="button"
                    >
                        {isDarkTheme ? <IconSun /> : <IconMoon />}
                    </button>
                    <button className="logout-btn" onClick={handleLogout} title="Đăng xuất">
                        <IconLogout />
                    </button>
                </div>
            </div>
        </aside>
    );
};

export default Sidebar;
