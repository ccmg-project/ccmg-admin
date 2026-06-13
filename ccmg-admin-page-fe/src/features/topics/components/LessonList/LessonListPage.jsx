import React, { useState, useEffect } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { FiPlus, FiEdit2, FiTrash2, FiArrowLeft, FiFileText, FiImage, FiEye, FiRefreshCw, FiSearch } from 'react-icons/fi';
import topicApi from '../../../../services/topicApi';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';
import SearchInput from '../../../../components/common/SearchInput';
import MobileDrawer from '../../../../components/common/MobileDrawer';
import MobileFab from '../../../../components/common/MobileFab';
import PageHeader from '../../../../components/common/PageHeader';
import { PageAddLink, PageRefreshButton } from '../../../../components/common/PageActionButton';
import RowActionButton, { RowActionLink } from '../../../../components/common/RowActionButton';
import useSearch from '../../../../hooks/useSearch';
import useAppRefresh from '../../../../hooks/useAppRefresh';
import { QUERY_KEYS } from '../../../../constants/queryKeys';
import { normalizeSpaces } from '../../../../utils/stringUtils';
import './LessonListPage.css';

// Component hiển thị 1 dòng bài học
const LessonItem = ({ lesson, index, handleDelete, courseId, topicId }) => {
    return (
        <tr>
            <td className="text-center" style={{ width: '60px' }} data-label="#">
                <span className="lesson-index">{index + 1}</span>
            </td>
            <td data-label="Tên Bài học">
                <div className="d-flex align-items-center">
                    {/* Thumbnail */}
                    {lesson.imageUrl ? (
                        <img
                            src={lesson.imageUrl}
                            alt={lesson.lessonName}
                            className="lesson-thumb"
                        />
                    ) : (
                        <div className="lesson-thumb-placeholder">
                            <FiImage />
                        </div>
                    )}
                    <div>
                        <div className="lesson-name text-truncate" title={lesson.lessonName}>{lesson.lessonName}</div>
                    </div>
                </div>
            </td>
            <td data-label="Mô tả">
                <div className="lesson-description text-truncate" style={{ maxWidth: '100%' }} title={lesson.description}>
                    {lesson.description || 'Không có mô tả'}
                </div>
            </td>
            <td data-label="Thao tác">
                {/* Các nút hành động */}
                <div className="actions-cell">
                    <RowActionLink
                        to={`/topics/${topicId}/lessons/${lesson.id}?courseId=${courseId}`}
                        variant="view"
                        className="lesson-view-btn"
                        icon={<FiEye />}
                        title="Xem chi tiết"
                    />
                    <RowActionLink
                        to={`/topics/${topicId}/lessons/${lesson.id}/edit?courseId=${courseId}`}
                        variant="edit"
                        icon={<FiEdit2 />}
                        title="Chỉnh sửa"
                    />
                    <RowActionButton
                        variant="delete"
                        icon={<FiTrash2 />}
                        title="Xóa"
                        onClick={() => handleDelete(lesson.id)}
                    />
                </div>
            </td>
        </tr>
    );
};

const LessonListPage = () => {
    const { topicId } = useParams();
    const [searchParams] = useSearchParams();
    const courseId = searchParams.get('courseId');

    const [deleteModal, setDeleteModal] = useState({ isOpen: false, lessonId: null, lessonName: '' });
    const [isDeleting, setIsDeleting] = useState(false);
    const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);

    const { searchTerm, setSearchTerm, debouncedSearchTerm } = useSearch();
    const { refresh, invalidate } = useAppRefresh();

    // 1. Lấy thông tin chủ đề
    const { data: topicData = {} } = useQuery({
        queryKey: [QUERY_KEYS.TOPIC_DETAIL, courseId, topicId],
        queryFn: () => topicApi.getTopic(courseId, topicId),
        enabled: !!courseId && !!topicId,
        // Luôn refetch khi mở màn để tránh hiển thị tên chủ đề cũ do cache còn "fresh".
        refetchOnMount: 'always'
    });

    const topicName = topicData.topicName || '...';
    const topicDesc = topicData.description || 'Chưa có mô tả cho chủ đề này';

    // 2. Lấy danh sách bài học
    const { data: lessons = [], isLoading, isRefetching } = useQuery({
        queryKey: [QUERY_KEYS.LESSONS, courseId, topicId],
        queryFn: () => topicApi.getLessons(courseId, topicId),
        enabled: !!courseId && !!topicId,
        onError: () => toast.error('Không thể tải danh sách bài học.')
    });

    // Handle Refresh
    const handleRefresh = () => {
        refresh([QUERY_KEYS.LESSONS, courseId, topicId]);
        invalidate([QUERY_KEYS.TOPIC_DETAIL, courseId, topicId]);
    };

    // Filter Logic
    const filteredLessons = React.useMemo(() => {
        if (!debouncedSearchTerm) return lessons;
        const lowerSearch = normalizeSpaces(debouncedSearchTerm).toLowerCase();
        return lessons.filter(lesson =>
            (lesson.lessonName && normalizeSpaces(lesson.lessonName).toLowerCase().includes(lowerSearch)) ||
            (lesson.description && normalizeSpaces(lesson.description).toLowerCase().includes(lowerSearch))
        );
    }, [lessons, debouncedSearchTerm]);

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
            invalidate([QUERY_KEYS.LESSONS, courseId, topicId]); // Refresh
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
            <PageHeader
                className="lesson-header"
                content={(
                    <div className="header-content">
                        <Link to="/topics" className="back-link">
                            <FiArrowLeft /> Quay lại danh sách Chủ đề
                        </Link>
                        <h2>{topicName}</h2>
                        <p style={{ maxWidth: '600px', opacity: 0.9 }}>{topicDesc}</p>
                    </div>
                )}
                search={(
                    <div className="lesson-search-box" style={{ marginTop: '1rem' }}>
                        <SearchInput
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Tìm kiếm bài học..."
                        />
                    </div>
                )}
                actions={(
                    <>
                        <PageRefreshButton
                            className="desktop-only"
                            icon={<FiRefreshCw />}
                            onClick={handleRefresh}
                            isLoading={isRefetching}
                            title="Làm mới danh sách"
                        />
                        <PageAddLink
                            to={`/topics/${topicId}/lessons/new?courseId=${courseId}`}
                            className="text-decoration-none"
                            icon={<FiPlus />}
                        >
                            Thêm Bài học
                        </PageAddLink>
                    </>
                )}
            />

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
                        ) : filteredLessons.length === 0 ? (
                            <tr>
                                <td colSpan="4" className="text-center lesson-empty-cell">
                                    <div className="lesson-empty-state">
                                        <FiFileText className="lesson-empty-icon" />
                                        <p>{searchTerm ? 'Không tìm thấy bài học nào phù hợp.' : 'Chưa có bài học nào trong chủ đề này.'}</p>
                                    </div>
                                </td>
                            </tr>
                        ) : (
                            filteredLessons.map((lesson, index) => (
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

            {/* Mobile Actions FAB */}
            <MobileFab
                onClick={() => setIsMobileFilterOpen(true)}
                icon={<FiSearch />}
                title="Tìm kiếm"
            />

            {/* Mobile Filter Drawer */}
            <MobileDrawer
                isOpen={isMobileFilterOpen}
                onClose={() => setIsMobileFilterOpen(false)}
                title="Tìm kiếm bài học"
            >
                <div className="p-3">
                    <label className="fw-bold mb-2 d-block">Từ khóa tìm kiếm</label>
                    <SearchInput
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Nhập tên bài học..."
                    />
                </div>
            </MobileDrawer>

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
