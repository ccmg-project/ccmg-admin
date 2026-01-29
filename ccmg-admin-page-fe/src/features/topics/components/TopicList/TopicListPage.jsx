// Trang quản lý danh sách chủ đề - phân theo Cơ sở và Chuyên môn
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { FiPlus, FiBook, FiZap } from 'react-icons/fi';
import topicApi from '../../../../services/topicApi';
import { getCourseIdForCategory } from '../../../../services/courseCatalog';
import TopicTable from './TopicTable';
import TopicModal from './TopicModal';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';
import Pagination from '../../../../components/common/Pagination';
import './TopicListPage.css';

const TopicListPage = () => {
    const [selectedCategory, setSelectedCategory] = useState('co-so');
    const [topics, setTopics] = useState([]);
    const [isLoading, setIsLoading] = useState(false);

    // Phân trang
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 8;

    // Lấy danh sách hiển thị theo trang
    const paginatedTopics = topics.slice(
        (currentPage - 1) * itemsPerPage,
        currentPage * itemsPerPage
    );

    // State cho modal
    const [showModal, setShowModal] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [isViewing, setIsViewing] = useState(false);
    const [currentTopic, setCurrentTopic] = useState(null);
    const [deleteModal, setDeleteModal] = useState({ isOpen: false, topic: null });
    const [isDeleting, setIsDeleting] = useState(false);

    const navigate = useNavigate();
    const courseId = getCourseIdForCategory(selectedCategory);

    // Load danh sách khi category thay đổi
    useEffect(() => {
        fetchTopics();
        setCurrentPage(1);
    }, [selectedCategory]);

    // Lấy danh sách chủ đề từ API
    const fetchTopics = async () => {
        setIsLoading(true);
        try {
            const data = await topicApi.getTopics(courseId);
            setTopics(data);
        } catch (error) {
            console.error(error);
            toast.error('Không thể tải danh sách chủ đề.');
        } finally {
            setIsLoading(false);
        }
    };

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
                await topicApi.updateTopic(courseId, formData.id, formData);
                toast.success('Cập nhật chủ đề thành công!');
            } else {
                await topicApi.createTopic(courseId, formData);
                toast.success('Tạo chủ đề thành công!');
            }
            fetchTopics();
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
            fetchTopics();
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
            <div className="topic-header">
                <div className="header-content">
                    <h2>Quản Lý Chủ Đề</h2>
                    <p>Danh sách các chủ đề và bài học trong hệ thống</p>

                    {/* Toggle chọn lĩnh vực */}
                    <div className="topic-toggles">
                        <div className="toggle-group">
                            <button
                                className={`toggle-btn ${selectedCategory === 'co-so' ? 'active' : ''}`}
                                onClick={() => setSelectedCategory('co-so')}
                            >
                                <FiBook /> Kiến thức Cơ sở
                            </button>
                            <button
                                className={`toggle-btn ${selectedCategory === 'chuyen-mon' ? 'active' : ''}`}
                                onClick={() => setSelectedCategory('chuyen-mon')}
                            >
                                <FiZap /> Kiến thức Chuyên môn
                            </button>
                        </div>
                    </div>
                </div>
                <button className="add-btn" onClick={() => handleOpenModal()}>
                    <FiPlus /> Thêm Chủ đề Mới
                </button>
            </div>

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
                total={topics.length}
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
