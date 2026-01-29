// Trang danh sách bài học trong 1 chủ đề
import React, { useState, useEffect } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { FiPlus, FiEdit2, FiTrash2, FiArrowLeft, FiFileText, FiImage, FiEye } from 'react-icons/fi';
import topicApi from '../../../../services/topicApi';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';
import './LessonListPage.css';

// Component hiển thị 1 dòng bài học
const LessonItem = ({ lesson, index, handleDelete, courseId, topicId }) => {
    return (
        <tr>
            <td className="text-center" style={{ width: '60px' }}>
                <span className="fw-bold text-muted">{index + 1}</span>
            </td>
            <td>
                <div className="d-flex align-items-center">
                    {/* Thumbnail */}
                    {lesson.imageUrl ? (
                        <img
                            src={lesson.imageUrl}
                            alt={lesson.lessonName}
                            style={{ width: '40px', height: '40px', borderRadius: '8px', objectFit: 'cover', marginRight: '12px' }}
                        />
                    ) : (
                        <div style={{ width: '40px', height: '40px', borderRadius: '8px', background: '#e2e8f0', marginRight: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}>
                            <FiImage />
                        </div>
                    )}
                    <div>
                        <div className="fw-bold text-dark text-truncate" title={lesson.lessonName}>{lesson.lessonName}</div>
                    </div>
                </div>
            </td>
            <td>
                <div className="text-muted text-truncate" style={{ maxWidth: '100%' }} title={lesson.description}>
                    {lesson.description || 'Không có mô tả'}
                </div>
            </td>
            <td>
                {/* Các nút hành động */}
                <div className="actions-cell">
                    <Link
                        to={`/topics/${topicId}/lessons/${lesson.id}?courseId=${courseId}`}
                        className="action-btn view"
                        title="Xem chi tiết"
                        style={{ background: '#eff6ff', color: '#3b82f6' }}
                    >
                        <FiEye />
                    </Link>
                    <Link
                        to={`/topics/${topicId}/lessons/${lesson.id}/edit?courseId=${courseId}`}
                        className="action-btn edit"
                        title="Chỉnh sửa"
                    >
                        <FiEdit2 />
                    </Link>
                    <button
                        className="action-btn delete"
                        onClick={() => handleDelete(lesson.id)}
                        title="Xóa"
                    >
                        <FiTrash2 />
                    </button>
                </div>
            </td>
        </tr>
    );
};

const LessonListPage = () => {
    const { topicId } = useParams();
    const [searchParams] = useSearchParams();
    const courseId = searchParams.get('courseId');
    const [topicName, setTopicName] = useState('...');
    const [topicDesc, setTopicDesc] = useState('');

    const [lessons, setLessons] = useState([]);
    const [isLoading, setIsLoading] = useState(false);
    const [deleteModal, setDeleteModal] = useState({ isOpen: false, lessonId: null, lessonName: '' });
    const [isDeleting, setIsDeleting] = useState(false);

    // Load danh sách khi component mount
    useEffect(() => {
        if (courseId && topicId) {
            fetchLessons();
            fetchTopicDetails();
        }
    }, [courseId, topicId]);

    // Lấy thông tin chủ đề
    const fetchTopicDetails = async () => {
        try {
            const topic = await topicApi.getTopic(courseId, topicId);
            setTopicName(topic.topicName);
            setTopicDesc(topic.description || 'Chưa có mô tả cho chủ đề này');
        } catch (error) {
            console.error('Error fetching topic details:', error);
        }
    };

    // Lấy danh sách bài học
    const fetchLessons = async () => {
        setIsLoading(true);
        try {
            const data = await topicApi.getLessons(courseId, topicId);
            setLessons(data);
        } catch (error) {
            console.error(error);
            toast.error('Không thể tải danh sách bài học.');
        } finally {
            setIsLoading(false);
        }
    };

    // Mở modal xác nhận xóa
    const handleDelete = (lessonId) => {
        const lesson = lessons.find(l => l.id === lessonId);
        if (lesson) {
            setDeleteModal({ isOpen: true, lessonId, lessonName: lesson.lessonName });
        }
    };

    // Xác nhận xóa
    const onConfirmDelete = async () => {
        const { lessonId } = deleteModal;
        if (!lessonId) return;

        setIsDeleting(true);
        try {
            await topicApi.deleteLesson(courseId, topicId, lessonId);
            toast.success('Xóa bài học thành công');
            fetchLessons();
            setDeleteModal({ isOpen: false, lessonId: null, lessonName: '' });
        } catch (error) {
            console.error(error);
            toast.error('Không thể xóa bài học.');
            setDeleteModal({ isOpen: false, lessonId: null, lessonName: '' });
        } finally {
            setIsDeleting(false);
        }
    };

    if (!courseId) {
        return <div className="alert alert-danger m-4">Thiếu CourseID. Vui lòng quay lại danh sách chủ đề.</div>;
    }

    return (
        <div className="lesson-list-page">
            {/* Header */}
            <div className="lesson-header">
                <div className="header-content">
                    <Link to="/topics" className="back-link">
                        <FiArrowLeft /> Quay lại danh sách Chủ đề
                    </Link>
                    <h2>{topicName}</h2>
                    <p style={{ maxWidth: '600px', opacity: 0.9 }}>{topicDesc}</p>
                </div>
                <Link to={`/topics/${topicId}/lessons/new?courseId=${courseId}`} className="add-btn text-decoration-none">
                    <FiPlus /> Thêm Bài học
                </Link>
            </div>

            {/* Bảng danh sách */}
            <div className="table-container">
                <table className="data-table">
                    <thead>
                        <tr>
                            <th className="text-center" style={{ width: '60px' }}>#</th>
                            <th style={{ width: '35%' }}>Tên Bài học</th>
                            <th>Mô tả</th>
                            <th className="text-center" style={{ width: '180px' }}>Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        {isLoading ? (
                            <tr>
                                <td colSpan="4" className="text-center py-5">
                                    <div className="spinner-border text-primary" role="status">
                                        <span className="visually-hidden">Loading...</span>
                                    </div>
                                </td>
                            </tr>
                        ) : lessons.length === 0 ? (
                            <tr>
                                <td colSpan="4" className="text-center empty-cell">
                                    <div className="empty-state">
                                        <FiFileText className="empty-icon" />
                                        <p>Chưa có bài học nào trong chủ đề này.</p>
                                    </div>
                                </td>
                            </tr>
                        ) : (
                            lessons.map((lesson, index) => (
                                <LessonItem
                                    key={lesson.id}
                                    index={index}
                                    lesson={lesson}
                                    handleDelete={handleDelete}
                                    courseId={courseId}
                                    topicId={topicId}
                                />
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {/* Modal xác nhận xóa */}
            <ConfirmationModal
                isOpen={deleteModal.isOpen}
                onClose={() => setDeleteModal({ isOpen: false, lessonId: null, lessonName: '' })}
                onConfirm={onConfirmDelete}
                title="Xóa bài học"
                message={`Bạn có chắc chắn muốn xóa bài học "${deleteModal.lessonName}"? Hành động này không thể hoàn tác.`}
                confirmLabel="Xóa bài học"
                isDanger={true}
                isLoading={isDeleting}
            />
        </div>
    );
};

export default LessonListPage;
