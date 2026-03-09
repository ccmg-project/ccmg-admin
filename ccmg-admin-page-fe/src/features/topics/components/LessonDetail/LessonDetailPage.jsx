// Trang xem chi tiết bài học
import React, { useState, useEffect } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { FaArrowLeft, FaEdit, FaFileAlt } from 'react-icons/fa';
import topicApi from '../../../../services/topicApi';
import './LessonDetailPage.css';

const LessonDetailPage = () => {
    const { topicId, lessonId } = useParams();
    const [searchParams] = useSearchParams();
    const courseId = searchParams.get('courseId');

    const [lesson, setLesson] = useState(null);
    const [isLoading, setIsLoading] = useState(true);

    // Load dữ liệu bài học
    useEffect(() => {
        if (courseId && topicId && lessonId) {
            fetchLesson();
        }
    }, [courseId, topicId, lessonId]);

    const fetchLesson = async () => {
        setIsLoading(true);
        try {
            const data = await topicApi.getLesson(courseId, topicId, lessonId);
            setLesson(data);
        } catch (error) {
            console.error(error);
        } finally {
            setIsLoading(false);
        }
    };

    if (!courseId) return <div className="alert alert-danger m-4">Thiếu thông tin khóa học.</div>;
    if (isLoading) return <div className="text-center py-5"><div className="spinner-border text-primary"></div></div>;
    if (!lesson) return <div className="alert alert-warning m-4">Không tìm thấy bài học.</div>;

    return (
        <div className="lesson-detail-page">
            {/* Header */}
            <div className="lesson-detail-header">
                <div className="container-fluid px-3 px-lg-5">
                    <Link to={`/topics/${topicId}/lessons?courseId=${courseId}`} className="back-link">
                        <FaArrowLeft /> Quay lại danh sách
                    </Link>

                    <div className="lesson-meta-bar mt-3">
                        <div className="lesson-title-section">
                            <h1>{lesson.lessonName}</h1>
                            <span className="lesson-order-badge">Thứ tự hiển thị: {lesson.order}</span>
                        </div>
                        <Link
                            to={`/topics/${topicId}/lessons/${lessonId}/edit?courseId=${courseId}`}
                            className="edit-btn"
                        >
                            <FaEdit /> Chỉnh sửa
                        </Link>
                    </div>
                </div>
            </div>

            <div className="container-fluid px-3 px-lg-5">
                {/* Card thông tin */}
                <div className="lesson-info-card">
                    {lesson.imageUrl && (
                        <img
                            src={lesson.imageUrl}
                            alt={lesson.lessonName}
                            className="lesson-thumbnail"
                        />
                    )}
                    <div className="lesson-info-content">
                        <h3>Mô tả ngắn</h3>
                        <p className="lesson-description">{lesson.description || 'Chưa có mô tả cho bài học này.'}</p>
                    </div>
                </div>

                {/* Nội dung chi tiết */}
                <div className="lesson-content-container">
                    <div className="content-header">
                        <FaFileAlt className="text-primary" />
                        Nội dung chi tiết
                    </div>
                    <div className="markdown-body quill-content">
                        {lesson.content ? (
                            <div dangerouslySetInnerHTML={{ __html: lesson.content }} />
                        ) : (
                            <div className="text-center py-5 text-muted fst-italic">
                                Bài học này chưa có nội dung chi tiết.
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default LessonDetailPage;
