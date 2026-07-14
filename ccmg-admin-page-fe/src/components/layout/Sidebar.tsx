import React, { useState, useEffect } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Button, Menu, ConfigProvider, Avatar } from 'antd';
import { useAuth } from '../../context/AuthContext';
import type { ThemeMode } from '../../shared/types/theme';
import './Sidebar.css';

type SidebarProps = {
  isOpen: boolean;
  onClose: () => void;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
};

type NavItem = {
  path: string;
  label: string;
  icon: React.ReactNode;
  highlight?: boolean;
};

type IconChevronProps = {
  direction?: 'left' | 'right';
};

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

const IconTrophy = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
    <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
    <path d="M4 22h16" />
    <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
    <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
    <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
  </svg>
);

const IconKey = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4" />
    <path d="m21 2-9.6 9.6" />
    <circle cx="7.5" cy="15.5" r="5.5" />
  </svg>
);

const IconChevron = ({ direction = 'left' }: IconChevronProps) => (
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

const navItems: NavItem[] = [
  { path: '/questions', label: 'Quản lý câu hỏi', icon: <IconDashboard /> },
  { path: '/exams', label: 'Quản lý bộ đề', icon: <IconExam /> },
  { path: '/topics', label: 'Quản lý chủ đề', icon: <IconBook /> },
  { path: '/dictionaries', label: 'Quản lý từ điển', icon: <IconDictionary /> },
  { path: '/tts-abbreviations', label: 'Quản lý từ viết tắt', icon: <IconVolume /> },
  { path: '/banners', label: 'Quản lý Banner Ads', icon: <IconBanner /> },
  { path: '/video-ads', label: 'Quản lý Video Ads', icon: <IconVideo /> },
  { path: '/course-builder', label: 'Quản lý Khóa học', icon: <IconBook /> },
  { path: '/announcements', label: 'Tin tức & Thông báo', icon: <IconBell /> },
  { path: '/users', label: 'Quản lý người dùng', icon: <IconUsers /> },
  { path: '/roles', label: 'Quản lý vai trò', icon: <IconKey /> },
  { path: '/ranking-config', label: 'Cấu hình xếp hạng', icon: <IconTrophy /> },
  { path: '/approval-requests', label: 'Duyệt thay đổi', icon: <IconShieldCheck /> },
];

// Tách rule hiển thị menu theo role để Sidebar chỉ tập trung render giao diện.
const canViewNavItem = (item: NavItem, roles: string[]) => {
  if (roles.includes('admin')) return true;

  if (roles.includes('law')) {
    return ['/questions', '/exams', '/topics', '/dictionaries', '/tts-abbreviations'].includes(item.path);
  }

  return false;
};

const Sidebar = ({
  isOpen,
  onClose,
  theme = 'light',
  onToggleTheme = () => {},
}: SidebarProps) => {
  const { user, logout } = useAuth();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const isDarkTheme = theme === 'dark';
  const userRoles = Array.isArray(user?.roles) ? user.roles : [];

  useEffect(() => {
    if (location.pathname.startsWith('/course-builder/editor')) {
      setIsCollapsed(true);
    }
  }, [location.pathname]);

  const handleLogout = async () => {
    await logout();
  };

  const menuItems = navItems
    .filter((item) => canViewNavItem(item, userRoles))
    .map((item) => ({
      key: item.path,
      icon: <span className="ant-menu-custom-icon" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{item.icon}</span>,
      label: item.label,
    }));

  return (
    <aside className={`sidebar ${isCollapsed ? 'collapsed' : ''} ${isOpen ? 'mobile-open' : ''}`}>
      <button
        type="button"
        className="mobile-close-btn"
        onClick={onClose}
      >
        <IconChevron direction="left" />
      </button>

      <div className="sidebar-header">
        <div className="logo-container">
          <span className="logo-text">CCMG Admin</span>
        </div>
      </div>

      <div className="sidebar-nav-container" style={{ flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden' }}>
        <ConfigProvider
          theme={{
            components: {
              Menu: {
                itemBg: 'transparent',
                itemColor: isDarkTheme ? '#aebbd0' : 'var(--text-secondary)',
                itemHoverBg: isDarkTheme ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.04)',
                itemHoverColor: isDarkTheme ? '#ffffff' : 'var(--text-primary)',
                itemSelectedBg: isDarkTheme ? 'var(--color-primary)' : 'rgba(37, 99, 235, 0.08)',
                itemSelectedColor: isDarkTheme ? '#ffffff' : 'var(--color-primary)',
                itemMarginInline: 12,
                itemBorderRadius: 8,
                itemHeight: 44,
                iconSize: 20,
              }
            }
          }}
        >
          <Menu
            mode="inline"
            theme={isDarkTheme ? 'dark' : 'light'}
            selectedKeys={[location.pathname === '/' ? '/questions' : location.pathname]}
            items={menuItems}
            onClick={({ key }) => {
              navigate(key);
              if (isOpen) onClose();
            }}
            inlineCollapsed={isCollapsed}
            style={{ borderRight: 'none', background: 'transparent' }}
          />
        </ConfigProvider>
      </div>

      <button
        type="button"
        className="collapse-toggle"
        onClick={() => setIsCollapsed((prev) => !prev)}
        title={isCollapsed ? 'Mở rộng' : 'Thu gọn'}
      >
        <IconChevron direction={isCollapsed ? 'right' : 'left'} />
      </button>

      <div className="sidebar-footer">
        <div className="user-profile">
          <Avatar 
            size={32} 
            style={{ backgroundColor: '#64748b', fontWeight: 600, flexShrink: 0 }}
          >
            {user?.displayName?.[0]?.toUpperCase() || user?.username?.[0]?.toUpperCase() || 'U'}
          </Avatar>
          <div className="sidebar-user-info">
            <span className="sidebar-user-name">{user?.displayName || user?.username || 'User'}</span>
            <span className="user-role">
              {userRoles.includes('admin') ? 'ADMIN' : userRoles.includes('law') ? 'LAW' : 'USER'}
            </span>
          </div>
        </div>

        <div className="sidebar-footer-actions">
          <button
            type="button"
            className="sidebar-theme-btn"
            onClick={onToggleTheme}
            title={isDarkTheme ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
          >
            {isDarkTheme ? <IconSun /> : <IconMoon />}
          </button>
          <button
            type="button"
            className="logout-btn"
            onClick={handleLogout}
            title="Đăng xuất"
          >
            <IconLogout />
          </button>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
