import React from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
const QuestionListPage = React.lazy(() => import('../../features/questions/components/QuestionList/QuestionListPage'));
const QuestionFormPage = React.lazy(() => import('../../features/questions/components/QuestionForm/QuestionFormPage'));
const UserListPage = React.lazy(() => import('../../features/users/components/UserListPage/UserListPage'));
const RoleListPage = React.lazy(() => import('../../features/roles/components/RoleListPage'));
const RankingConfigPage = React.lazy(() => import('../../features/ranking/components/RankingConfigPage'));
const ExamCreationPage = React.lazy(() => import('../../features/exams/components/ExamCreationPage'));
const ExamListPage = React.lazy(() => import('../../features/exams/components/ExamListPage'));
const TopicListPage = React.lazy(() => import('../../features/topics/components/TopicList/TopicListPage'));
const DictionaryListPage = React.lazy(() => import('../../features/dictionaries/components/DictionaryList/DictionaryListPage'));
const TtsAbbreviationPage = React.lazy(() => import('../../features/dictionaries/components/TtsAbbreviationPage/TtsAbbreviationPage'));
const LessonListPage = React.lazy(() => import('../../features/topics/components/LessonList/LessonListPage'));
const LessonFormPage = React.lazy(() => import('../../features/topics/components/LessonForm/LessonFormPage'));
const LessonDetailPage = React.lazy(() => import('../../features/topics/components/LessonDetail/LessonDetailPage'));
const AnnouncementListPage = React.lazy(() => import('../../features/announcements/components/AnnouncementListPage/AnnouncementListPage'));
const BannerListPage = React.lazy(() => import('../../features/banners/components/BannerListPage/BannerListPage'));
const VideoAdListPage = React.lazy(() => import('../../features/videoAds/components/VideoAdListPage/VideoAdListPage'));
const ApprovalRequestListPage = React.lazy(() => import('../../features/approvals/components/ApprovalRequestListPage'));
const CourseBuilderPage = React.lazy(() => import('../../features/course-builder/pages/CourseBuilderPage'));
const CourseBuilderDashboard = React.lazy(() => import('../../features/course-builder/pages/CourseBuilderDashboard'));
import { Button } from 'antd';
import { MenuOutlined } from '@ant-design/icons';
import RoleBasedRoute from '../RoleBasedRoute';
import type { ThemeMode } from '../../shared/types/theme';
import LoadingScreen from '../common/LoadingScreen';
import './AdminLayout.css';

const THEME_STORAGE_KEY = 'ccmg_admin_theme';
const THEME_MANUAL_KEY = 'ccmg_admin_theme_manual';

type AdminRouteProps = {
  allowedRoles: string[];
  children: React.ReactNode;
};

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

// Chỉ nhận theme hợp lệ để tránh dữ liệu localStorage cũ làm sai trạng thái giao diện.
const isThemeMode = (value: string): value is ThemeMode => value === 'light' || value === 'dark';

const getInitialTheme = (): ThemeMode => {
  if (typeof window === 'undefined') return 'light';

  const isManualTheme = window.localStorage.getItem(THEME_MANUAL_KEY) === '1';
  const savedTheme = String(window.localStorage.getItem(THEME_STORAGE_KEY) || '').trim().toLowerCase();

  // Chỉ khôi phục theme đã lưu khi người dùng đã chủ động chọn trước đó.
  if (isManualTheme && isThemeMode(savedTheme)) {
    return savedTheme;
  }

  // Mặc định luôn là sáng để tránh tự động vào dark theo hệ điều hành.
  return 'light';
};

const AdminRoute = ({ allowedRoles, children }: AdminRouteProps) => (
  <RoleBasedRoute allowedRoles={allowedRoles}>{children}</RoleBasedRoute>
);

const AdminLayout = () => {
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = React.useState(false);
  const [theme, setTheme] = React.useState<ThemeMode>(getInitialTheme);
  const location = useLocation();
  const isDarkTheme = theme === 'dark';

  // Đóng sidebar mobile khi route thay đổi để tránh overlay che nội dung mới.
  React.useEffect(() => {
    setIsMobileSidebarOpen(false);
  }, [location.pathname]);

  // Đồng bộ theme với CSS variables và AntD provider thông qua data-theme trên html.
  React.useEffect(() => {
    const normalizedTheme: ThemeMode = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', normalizedTheme);
    document.documentElement.style.setProperty('color-scheme', normalizedTheme);
    window.localStorage.setItem(THEME_STORAGE_KEY, normalizedTheme);
  }, [theme]);

  const handleToggleTheme = React.useCallback(() => {
    // Đánh dấu đây là lựa chọn thủ công để các lần truy cập sau giữ đúng ý người dùng.
    window.localStorage.setItem(THEME_MANUAL_KEY, '1');
    setTheme((prevTheme) => (prevTheme === 'dark' ? 'light' : 'dark'));
  }, []);

  return (
    <div className="admin-layout">
      <Sidebar
        isOpen={isMobileSidebarOpen}
        onClose={() => setIsMobileSidebarOpen(false)}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />

      <div
        className={`sidebar-overlay ${isMobileSidebarOpen ? 'visible' : ''}`}
        onClick={() => setIsMobileSidebarOpen(false)}
      />

      <main className="main-content">
        <div className="mobile-top-bar">
          <div className="mobile-top-left">
            <Button
              className="mobile-menu-btn"
              onClick={() => setIsMobileSidebarOpen((prev) => !prev)}
              title={isMobileSidebarOpen ? 'Đóng menu' : 'Mở menu'}
              type="text"
              icon={<MenuOutlined />}
            />
            <span className="mobile-app-title">CCMG Admin</span>
          </div>

          <Button
            className="mobile-theme-btn"
            onClick={handleToggleTheme}
            title={isDarkTheme ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
            type="text"
            icon={isDarkTheme ? <IconSun /> : <IconMoon />}
          />
        </div>

        <React.Suspense fallback={<LoadingScreen />}>
          <Routes>
            <Route path="/questions" element={<AdminRoute allowedRoles={['admin', 'law']}><QuestionListPage /></AdminRoute>} />
            <Route path="/questions/create" element={<AdminRoute allowedRoles={['admin', 'law']}><QuestionFormPage /></AdminRoute>} />
            <Route path="/questions/:id/edit" element={<AdminRoute allowedRoles={['admin', 'law']}><QuestionFormPage /></AdminRoute>} />

            <Route path="/exams" element={<AdminRoute allowedRoles={['admin', 'law']}><ExamListPage /></AdminRoute>} />
            <Route path="/exams/create" element={<AdminRoute allowedRoles={['admin', 'law']}><ExamCreationPage /></AdminRoute>} />
            <Route path="/exams/:id" element={<AdminRoute allowedRoles={['admin', 'law']}><ExamCreationPage /></AdminRoute>} />
            <Route path="/exams/:id/edit" element={<AdminRoute allowedRoles={['admin', 'law']}><ExamCreationPage /></AdminRoute>} />

            <Route path="/topics" element={<AdminRoute allowedRoles={['admin', 'law']}><TopicListPage /></AdminRoute>} />
            <Route path="/dictionaries" element={<AdminRoute allowedRoles={['admin', 'law']}><DictionaryListPage /></AdminRoute>} />
            <Route path="/tts-abbreviations" element={<AdminRoute allowedRoles={['admin', 'law']}><TtsAbbreviationPage /></AdminRoute>} />
            <Route path="/topics/:topicId/lessons" element={<AdminRoute allowedRoles={['admin', 'law']}><LessonListPage /></AdminRoute>} />
            <Route path="/topics/:topicId/lessons/new" element={<AdminRoute allowedRoles={['admin', 'law']}><LessonFormPage /></AdminRoute>} />
            <Route path="/topics/:topicId/lessons/:lessonId" element={<AdminRoute allowedRoles={['admin', 'law']}><LessonDetailPage /></AdminRoute>} />
            <Route path="/topics/:topicId/lessons/:lessonId/edit" element={<AdminRoute allowedRoles={['admin', 'law']}><LessonFormPage /></AdminRoute>} />

            <Route path="/banners" element={<AdminRoute allowedRoles={['admin']}><BannerListPage /></AdminRoute>} />
            <Route path="/video-ads" element={<AdminRoute allowedRoles={['admin']}><VideoAdListPage /></AdminRoute>} />
            
            {/* Cấu hình route cho Course Builder (Landing Page) */}
            <Route path="/course-builder" element={<AdminRoute allowedRoles={['admin']}><CourseBuilderDashboard /></AdminRoute>} />
            <Route path="/course-builder/editor" element={<AdminRoute allowedRoles={['admin']}><CourseBuilderPage /></AdminRoute>} />
            <Route path="/course-builder/editor/:id" element={<AdminRoute allowedRoles={['admin']}><CourseBuilderPage /></AdminRoute>} />
            
            <Route path="/announcements" element={<AdminRoute allowedRoles={['admin']}><AnnouncementListPage /></AdminRoute>} />
            <Route path="/users" element={<AdminRoute allowedRoles={['admin']}><UserListPage /></AdminRoute>} />
            <Route path="/roles" element={<AdminRoute allowedRoles={['admin']}><RoleListPage /></AdminRoute>} />
            <Route path="/ranking-config" element={<AdminRoute allowedRoles={['admin']}><RankingConfigPage /></AdminRoute>} />
            <Route path="/approval-requests" element={<AdminRoute allowedRoles={['admin']}><ApprovalRequestListPage /></AdminRoute>} />
            <Route path="/" element={<AdminRoute allowedRoles={['admin', 'law']}><QuestionListPage /></AdminRoute>} />
          </Routes>
        </React.Suspense>
      </main>
    </div>
  );
};

export default AdminLayout;
