// Trang quản lý danh sách chủ đề - phân theo Cơ sở và Chuyên môn
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { FiPlus, FiBook, FiZap, FiRefreshCw, FiSearch } from 'react-icons/fi';
import SearchInput from '../../../../components/common/SearchInput';
import topicApi from '../../../../services/topicApi';
import useSearch from '../../../../hooks/useSearch';
import useAppRefresh from '../../../../hooks/useAppRefresh';
import useClampedPagination from '../../../../hooks/useClampedPagination';
import { QUERY_KEYS } from '../../../../constants/queryKeys';
import { normalizeSpaces } from '../../../../utils/stringUtils';
import TopicTable from './TopicTable';
import TopicModal from './TopicModal';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';
import Pagination from '../../../../components/common/Pagination';
import MobileDrawer from '../../../../components/common/MobileDrawer';
import MobileFab from '../../../../components/common/MobileFab';
import PageHeader from '../../../../components/common/PageHeader';
import { PageAddButton, PageRefreshButton } from '../../../../components/common/PageActionButton';
import './TopicListPage.css';

const TopicListPage = () => {
    const [selectedCategory, setSelectedCategory] = useState('CO_SO');
    const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);

    const { refresh, invalidate } = useAppRefresh();
    const queryClient = useQueryClient();

    const { searchTerm, setSearchTerm, debouncedSearchTerm } = useSearch();

    const itemsPerPage = 8;

    const navigate = useNavigate();
    const courseId = selectedCategory;

    // Load danh sách khi category thay đổi (reset page & search)
    useEffect(() => {
        setSearchTerm('');
    }, [selectedCategory]);

    // Use Query để lấy danh sách
    const { data: topics = [], isLoading, isRefetching } = useQuery({
        queryKey: [QUERY_KEYS.TOPICS, courseId], // Key phụ thuộc courseId
        queryFn: () => topicApi.getTopics(courseId),
        onError: () => toast.error('Không thể tải danh sách chủ đề.'),
        keepPreviousData: true // Giữ data cũ khi chuyển tab để mượt hơn
    });

    // Handle Refresh
    const handleRefresh = () => refresh([QUERY_KEYS.TOPICS, courseId]);

    // Filter Logic
    const filteredTopics = React.useMemo(() => {
        if (!debouncedSearchTerm) return topics;
        const lowerSearch = normalizeSpaces(debouncedSearchTerm).toLowerCase();
        return topics.filter(topic =>
            (topic.topicName && normalizeSpaces(topic.topicName).toLowerCase().includes(lowerSearch)) ||
            (topic.description && normalizeSpaces(topic.description).toLowerCase().includes(lowerSearch))
        );
    }, [topics, debouncedSearchTerm]);

    // Phân trang dùng chung theo danh sách đã lọc, tự đưa page về vùng hợp lệ.
    const {
        currentPage,
        setCurrentPage,
        paginatedItems: paginatedTopics,
    } = useClampedPagination(filteredTopics, {
        pageSize: itemsPerPage,
        resetKey: `${selectedCategory}|${debouncedSearchTerm}`,
    });

    // State cho modal
    const [showModal, setShowModal] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [isViewing, setIsViewing] = useState(false);
    const [currentTopic, setCurrentTopic] = useState(null);
    const [deleteModal, setDeleteModal] = useState({ isOpen: false, topic: null });
    const [isDeleting, setIsDeleting] = useState(false);

    // Mở modal thêm/sửa
    const handleOpenModal = (topic = null) => {
        setIsViewing(false);
        if (topic) {
            setIsEditing(true);
            setCurrentTopic(topic);
        } else {
            setIsEditing(false);
            setCurrentTopic({ topicName: '', description: '' });
        }
        setShowModal(true);
    };

    // Mở modal xem chi tiết
    const handleViewModal = (topic) => {
        setIsViewing(true);
        setIsEditing(false);
        setCurrentTopic(topic);
        setShowModal(true);
    };

    const handleCloseModal = () => {
        setShowModal(false);
        setIsViewing(false);
        setIsEditing(false);
        setCurrentTopic(null);
    };

    // Submit form tạo/sửa
    const handleSubmit = async (formData) => {
        try {
            if (isEditing) {
                const editedTopicId = formData.id || currentTopic?.id;
                const response = await topicApi.updateTopic(courseId, editedTopicId, formData);
                toast.success('Cập nhật chủ đề thành công!');

                // Chuẩn hóa response vì có thể API trả thẳng object topic hoặc bọc trong field "data" (luồng approval).
                const updatedTopic = response?.id
                    ? response
                    : (response?.data?.id ? response.data : null);

                if (editedTopicId) {
                    const mergedTopic = {
                        ...(updatedTopic || {}),
                        id: updatedTopic?.id || editedTopicId,
                        topicName: updatedTopic?.topicName ?? formData.topicName,
                        description: updatedTopic?.description ?? formData.description,
                        category: updatedTopic?.category ?? courseId,
                    };

                    // Đồng bộ ngay cache detail + list để màn "Xem bài học" nhận tên mới mà không cần reload.
                    queryClient.setQueryData([QUERY_KEYS.TOPIC_DETAIL, courseId, editedTopicId], mergedTopic);
                    queryClient.setQueryData([QUERY_KEYS.TOPICS, courseId], (oldTopics) =>
                        Array.isArray(oldTopics)
                            ? oldTopics.map((topic) => (topic.id === editedTopicId ? { ...topic, ...mergedTopic } : topic))
                            : oldTopics
                    );

                    // Đánh dấu stale để lần truy cập kế tiếp vẫn lấy bản mới nhất từ server.
                    invalidate([QUERY_KEYS.TOPIC_DETAIL, courseId, editedTopicId]);
                }
            } else {
                await topicApi.createTopic(courseId, formData);
                toast.success('Tạo chủ đề thành công!');
            }
            invalidate([QUERY_KEYS.TOPICS, courseId]); // Refresh list
            handleCloseModal();
        } catch (error) {
            console.error(error);
            toast.error(error.message || 'Có lỗi xảy ra.');
        }
    };

    // Mở modal xác nhận xóa
    const handleDelete = (topicId) => {
        const topic = topics.find(t => t.id === topicId);
        if (topic) {
            setDeleteModal({ isOpen: true, topic });
        }
    };

    // Xác nhận xóa
    const onConfirmDelete = async () => {
        const { topic } = deleteModal;
        if (!topic) return;

        setIsDeleting(true);
        try {
            await topicApi.deleteTopic(courseId, topic.id);
            toast.success('Xóa chủ đề thành công');
            invalidate([QUERY_KEYS.TOPICS, courseId]); // Refresh list
            setDeleteModal({ isOpen: false, topic: null });
        } catch (error) {
            console.error(error);
            toast.error('Không thể xóa chủ đề.');
            setDeleteModal({ isOpen: false, topic: null });
        } finally {
            setIsDeleting(false);
        }
    };

    return (
        <div className="topic-list-page">
            {/* Header */}
            <PageHeader
                className="topic-header"
                content={(
                    <>
                        <div className="header-content-wrapper">
                            <h2>Quản Lý Chủ Đề</h2>
                            <p>Danh sách các chủ đề và bài học trong hệ thống</p>
                        </div>

                        {/* Toggle chọn lĩnh vực */}
                        <div className="topic-toggles">
                            <div className="toggle-group">
                                <button
                                    className={`toggle-btn ${selectedCategory === 'CO_SO' ? 'active' : ''}`}
                                    onClick={() => setSelectedCategory('CO_SO')}
                                >
                                    <FiBook /> Kiến thức Cơ sở
                                </button>
                                <button
                                    className={`toggle-btn ${selectedCategory === 'CHUYEN_MON' ? 'active' : ''}`}
                                    onClick={() => setSelectedCategory('CHUYEN_MON')}
                                >
                                    <FiZap /> Kiến thức Chuyên môn
                                </button>
                            </div>
                        </div>
                    </>
                )}
                search={(
                    <div className="topic-search-box" style={{ marginTop: '1rem' }}>
                        <SearchInput
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Tìm kiếm chủ đề..."
                        />
                    </div>
                )}
                actions={(
                    <>
                        <PageRefreshButton
                            className="desktop-only"
                            icon={<FiRefreshCw />}
                            onClick={handleRefresh}
                            disabled={isRefetching}
                            isLoading={isRefetching}
                            title="Làm mới danh sách"
                        />
                        <PageAddButton icon={<FiPlus />} onClick={() => handleOpenModal()}>
                            Thêm Chủ đề Mới
                        </PageAddButton>
                    </>
                )}
            />

            {/* Mobile Actions FAB */}
            <MobileFab
                onClick={() => setIsMobileFilterOpen(true)}
                icon={<FiSearch />}
                title="Bộ lọc & Tìm kiếm"
            />

            {/* Mobile Filter Drawer */}
            <MobileDrawer
                isOpen={isMobileFilterOpen}
                onClose={() => setIsMobileFilterOpen(false)}
                title="Bộ lọc & Tìm kiếm"
            >
                <div className="drawer-section">
                    <label>Tìm kiếm</label>
                    <SearchInput
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Tìm kiếm chủ đề..."
                    />
                </div>

                <div className="drawer-section">
                    <label>Lĩnh vực</label>
                    <div className="drawer-toggles">
                        <button
                            className={`drawer-toggle ${selectedCategory === 'CO_SO' ? 'active' : ''}`}
                            onClick={() => setSelectedCategory('CO_SO')}
                        >
                            Kiến thức Cơ sở
                        </button>
                        <button
                            className={`drawer-toggle ${selectedCategory === 'CHUYEN_MON' ? 'active' : ''}`}
                            onClick={() => setSelectedCategory('CHUYEN_MON')}
                        >
                            Kiến thức Chuyên môn
                        </button>
                    </div>
                </div>

                <button className="drawer-add-btn" onClick={() => {
                    handleOpenModal();
                    setIsMobileFilterOpen(false);
                }}>
                    <FiPlus /> Thêm Chủ đề Mới
                </button>
            </MobileDrawer>

            {/* Bảng danh sách */}
            <TopicTable
                topics={paginatedTopics}
                isLoading={isLoading}
                courseId={courseId}
                onView={handleViewModal}
                onEdit={handleOpenModal}
                onDelete={handleDelete}
            />

            {/* Phân trang */}
            <Pagination
                total={filteredTopics.length}
                page={currentPage}
                limit={itemsPerPage}
                onPageChange={(page) => setCurrentPage(page)}
            />

            {/* Modal thêm/sửa */}
            <TopicModal
                show={showModal}
                isEditing={isEditing}
                isViewing={isViewing}
                topic={currentTopic}
                category={selectedCategory}
                courseId={courseId}
                onClose={handleCloseModal}
                onSubmit={handleSubmit}
            />

            {/* Modal xác nhận xóa */}
            <ConfirmationModal
                isOpen={deleteModal.isOpen}
                onClose={() => setDeleteModal({ isOpen: false, topic: null })}
                onConfirm={onConfirmDelete}
                title="Xóa chủ đề"
                message={`Bạn có chắc chắn muốn xóa chủ đề "${deleteModal.topic?.topicName}"? Tất cả bài học bên trong cũng sẽ bị xóa vĩnh viễn.`}
                confirmLabel="Xóa chủ đề"
                isDanger={true}
                isLoading={isDeleting}
            />
        </div>
    );
};

export default TopicListPage;
