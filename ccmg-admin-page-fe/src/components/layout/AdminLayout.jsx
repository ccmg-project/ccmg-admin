// Layout chính của admin - gồm sidebar và nội dung
import React from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import QuestionListPage from '../../features/questions/components/QuestionList/QuestionListPage';
import QuestionFormPage from '../../features/questions/components/QuestionForm/QuestionFormPage';
import UserListPage from '../../features/users/components/UserListPage/UserListPage';
import ExamCreationPage from '../../features/exams/components/ExamCreationPage';
import ExamListPage from '../../features/exams/components/ExamListPage';
import TopicListPage from '../../features/topics/components/TopicList/TopicListPage';
import DictionaryListPage from '../../features/dictionaries/components/DictionaryList/DictionaryListPage';
import TtsAbbreviationPage from '../../features/dictionaries/components/TtsAbbreviationPage/TtsAbbreviationPage';
import LessonListPage from '../../features/topics/components/LessonList/LessonListPage';
import LessonFormPage from '../../features/topics/components/LessonForm/LessonFormPage';
import LessonDetailPage from '../../features/topics/components/LessonDetail/LessonDetailPage';
import AnnouncementListPage from '../../features/announcements/components/AnnouncementListPage/AnnouncementListPage';
import BannerListPage from '../../features/banners/components/BannerListPage/BannerListPage';
import VideoAdListPage from '../../features/videoAds/components/VideoAdListPage/VideoAdListPage';
import ApprovalRequestListPage from '../../features/approvals/components/ApprovalRequestListPage';
import RoleBasedRoute from '../RoleBasedRoute';
import './AdminLayout.css';

const THEME_STORAGE_KEY = 'ccmg_admin_theme';
const THEME_MANUAL_KEY = 'ccmg_admin_theme_manual';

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

const getInitialTheme = () => {
    if (typeof window === 'undefined') return 'light';

    const isManualTheme = window.localStorage.getItem(THEME_MANUAL_KEY) === '1';
    const savedTheme = String(window.localStorage.getItem(THEME_STORAGE_KEY) || '').trim().toLowerCase();

    // Chỉ khôi phục theme đã lưu khi người dùng đã chủ động chọn trước đó.
    if (isManualTheme && (savedTheme === 'light' || savedTheme === 'dark')) {
        return savedTheme;
    }

    // Mặc định luôn là sáng để tránh tự động vào dark theo hệ điều hành.
    return 'light';
};

const AdminLayout = () => {
    const [isMobileSidebarOpen, setIsMobileSidebarOpen] = React.useState(false);
    const [theme, setTheme] = React.useState(getInitialTheme);
    const location = useLocation();
    const isDarkTheme = theme === 'dark';

    React.useEffect(() => {
        setIsMobileSidebarOpen(false);
    }, [location.pathname]);

    React.useEffect(() => {
        const normalizedTheme = theme === 'dark' ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', normalizedTheme);
        document.documentElement.style.colorScheme = normalizedTheme;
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

            {/* Overlay mobile */}
            <div
                className={`sidebar-overlay ${isMobileSidebarOpen ? 'visible' : ''}`}
                onClick={() => setIsMobileSidebarOpen(false)}
            />

            <main className="main-content">
                {/* Mobile Top Bar */}
                <div className="mobile-top-bar">
                    <div className="mobile-top-left">
                        <button
                            className="mobile-menu-btn"
                            onClick={() => setIsMobileSidebarOpen((prev) => !prev)}
                            title={isMobileSidebarOpen ? 'Đóng menu' : 'Mở menu'}
                        >
                            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <line x1="3" y1="12" x2="21" y2="12"></line>
                                <line x1="3" y1="6" x2="21" y2="6"></line>
                                <line x1="3" y1="18" x2="21" y2="18"></line>
                            </svg>
                        </button>
                        <span className="mobile-app-title">CCMG Admin</span>
                    </div>
                    <button
                        type="button"
                        className="mobile-theme-btn"
                        onClick={handleToggleTheme}
                        title={isDarkTheme ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
                    >
                        {isDarkTheme ? <IconSun /> : <IconMoon />}
                    </button>
                </div>

                <Routes>
                    {/* Câu hỏi */}
                    <Route path="/questions" element={<RoleBasedRoute allowedRoles={['admin', 'law']}><QuestionListPage /></RoleBasedRoute>} />
                    <Route path="/questions/create" element={<RoleBasedRoute allowedRoles={['admin', 'law']}><QuestionFormPage /></RoleBasedRoute>} />
                    <Route path="/questions/:id/edit" element={<RoleBasedRoute allowedRoles={['admin', 'law']}><QuestionFormPage /></RoleBasedRoute>} />

                    {/* Bộ đề */}
                    <Route path="/exams" element={<RoleBasedRoute allowedRoles={['admin', 'law']}><ExamListPage /></RoleBasedRoute>} />
                    <Route path="/exams/create" element={<RoleBasedRoute allowedRoles={['admin', 'law']}><ExamCreationPage /></RoleBasedRoute>} />
                    <Route path="/exams/:id" element={<RoleBasedRoute allowedRoles={['admin', 'law']}><ExamCreationPage /></RoleBasedRoute>} />
                    <Route path="/exams/:id/edit" element={<RoleBasedRoute allowedRoles={['admin', 'law']}><ExamCreationPage /></RoleBasedRoute>} />

                    {/* Chủ đề & Bài học */}
                    <Route path="/topics" element={<RoleBasedRoute allowedRoles={['admin', 'law']}><TopicListPage /></RoleBasedRoute>} />
                    <Route path="/dictionaries" element={<RoleBasedRoute allowedRoles={['admin', 'law']}><DictionaryListPage /></RoleBasedRoute>} />
                    <Route path="/tts-abbreviations" element={<RoleBasedRoute allowedRoles={['admin', 'law']}><TtsAbbreviationPage /></RoleBasedRoute>} />
                    <Route path="/topics/:topicId/lessons" element={<RoleBasedRoute allowedRoles={['admin', 'law']}><LessonListPage /></RoleBasedRoute>} />
                    <Route path="/topics/:topicId/lessons/new" element={<RoleBasedRoute allowedRoles={['admin', 'law']}><LessonFormPage /></RoleBasedRoute>} />
                    <Route path="/topics/:topicId/lessons/:lessonId" element={<RoleBasedRoute allowedRoles={['admin', 'law']}><LessonDetailPage /></RoleBasedRoute>} />
                    <Route path="/topics/:topicId/lessons/:lessonId/edit" element={<RoleBasedRoute allowedRoles={['admin', 'law']}><LessonFormPage /></RoleBasedRoute>} />

                    {/* Khác (Chỉ admin) */}
                    <Route path="/banners" element={<RoleBasedRoute allowedRoles={['admin']}><BannerListPage /></RoleBasedRoute>} />
                    <Route path="/video-ads" element={<RoleBasedRoute allowedRoles={['admin']}><VideoAdListPage /></RoleBasedRoute>} />
                    <Route path="/announcements" element={<RoleBasedRoute allowedRoles={['admin']}><AnnouncementListPage /></RoleBasedRoute>} />
                    <Route path="/users" element={<RoleBasedRoute allowedRoles={['admin']}><UserListPage /></RoleBasedRoute>} />
                    <Route path="/approval-requests" element={<RoleBasedRoute allowedRoles={['admin']}><ApprovalRequestListPage /></RoleBasedRoute>} />
                    <Route path="/" element={<RoleBasedRoute allowedRoles={['admin', 'law']}><QuestionListPage /></RoleBasedRoute>} />
                </Routes>
            </main>
        </div>
    );
};

export default AdminLayout;
