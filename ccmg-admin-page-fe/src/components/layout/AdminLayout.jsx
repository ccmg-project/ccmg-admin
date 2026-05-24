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

const AdminLayout = () => {
    const [isMobileSidebarOpen, setIsMobileSidebarOpen] = React.useState(false);
    const location = useLocation();

    React.useEffect(() => {
        setIsMobileSidebarOpen(false);
    }, [location.pathname]);

    return (
        <div className="admin-layout">
            <Sidebar
                isOpen={isMobileSidebarOpen}
                onClose={() => setIsMobileSidebarOpen(false)}
            />

            {/* Overlay mobile */}
            <div
                className={`sidebar-overlay ${isMobileSidebarOpen ? 'visible' : ''}`}
                onClick={() => setIsMobileSidebarOpen(false)}
            />

            <main className="main-content">
                {/* Mobile Top Bar */}
                <div className="mobile-top-bar">
                    <button
                        className="mobile-menu-btn"
                        onClick={() => setIsMobileSidebarOpen(prev => !prev)}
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
