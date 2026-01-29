// Layout chính của admin - gồm sidebar và nội dung
import React from 'react';
import { Routes, Route } from 'react-router-dom';
import Sidebar from './Sidebar';
import QuestionListPage from '../../features/questions/components/QuestionList/QuestionListPage';
import QuestionFormPage from '../../features/questions/components/QuestionForm/QuestionFormPage';
import UserListPage from '../../features/users/components/UserListPage/UserListPage';
import ExamCreationPage from '../../features/exams/components/ExamCreationPage';
import ExamListPage from '../../features/exams/components/ExamListPage';
import TopicListPage from '../../features/topics/components/TopicList/TopicListPage';
import LessonListPage from '../../features/topics/components/LessonList/LessonListPage';
import LessonFormPage from '../../features/topics/components/LessonForm/LessonFormPage';
import LessonDetailPage from '../../features/topics/components/LessonDetail/LessonDetailPage';
import AnnouncementListPage from '../../features/announcements/components/AnnouncementListPage/AnnouncementListPage';
import BannerListPage from '../../features/banners/components/BannerListPage/BannerListPage';
import './AdminLayout.css';

const AdminLayout = () => {
    return (
        <div className="admin-layout">
            <Sidebar />
            <main className="main-content">
                <Routes>
                    {/* Câu hỏi */}
                    <Route path="/questions" element={<QuestionListPage />} />
                    <Route path="/questions/new" element={<QuestionFormPage />} />
                    <Route path="/questions/:id/edit" element={<QuestionFormPage />} />

                    {/* Bộ đề */}
                    <Route path="/exams" element={<ExamListPage />} />
                    <Route path="/exams/create" element={<ExamCreationPage />} />
                    <Route path="/exams/:id" element={<ExamCreationPage />} />
                    <Route path="/exams/:id/edit" element={<ExamCreationPage />} />

                    {/* Chủ đề & Bài học */}
                    <Route path="/topics" element={<TopicListPage />} />
                    <Route path="/topics/:topicId/lessons" element={<LessonListPage />} />
                    <Route path="/topics/:topicId/lessons/new" element={<LessonFormPage />} />
                    <Route path="/topics/:topicId/lessons/:lessonId" element={<LessonDetailPage />} />
                    <Route path="/topics/:topicId/lessons/:lessonId/edit" element={<LessonFormPage />} />

                    {/* Khác */}
                    <Route path="/banners" element={<BannerListPage />} />
                    <Route path="/announcements" element={<AnnouncementListPage />} />
                    <Route path="/users" element={<UserListPage />} />
                    <Route path="/" element={<QuestionListPage />} />
                </Routes>
            </main>
        </div>
    );
};

export default AdminLayout;
