// Trang danh sách bộ đề thi
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { FiPlus, FiSearch, FiRefreshCw, FiEdit2, FiTrash2, FiClock, FiFileText, FiCheckSquare, FiEdit3, FiBook, FiZap, FiEye } from 'react-icons/fi';
import { getAllExams, deleteExam } from '../../../services/examApi';
import ConfirmationModal from '../../../components/common/ConfirmationModal';
import Pagination from '../../../components/common/Pagination';
import './ExamListPage.css';

const ExamListPage = () => {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [searchTerm, setSearchTerm] = useState('');
    const [filterType, setFilterType] = useState('all');
    const [filterCategory, setFilterCategory] = useState('all');
    const [isRefreshing, setIsRefreshing] = useState(false);

    // Phân trang
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;

    const [deleteModal, setDeleteModal] = useState({ isOpen: false, exam: null });

    // Lấy danh sách bộ đề
    const { data: exams = [], isLoading, refetch } = useQuery({
        queryKey: ['exams'],
        queryFn: getAllExams,
        staleTime: 5 * 60 * 1000,
    });

    // Mutation xóa bộ đề
    const deleteMutation = useMutation({
        mutationFn: deleteExam,
        onSuccess: () => {
            queryClient.invalidateQueries(['exams']);
            toast.success('Đã xóa bộ đề thành công');
            setDeleteModal({ isOpen: false, exam: null });
        },
        onError: (error) => {
            console.error(error);
            toast.error('Không thể xóa bộ đề: ' + (error.message || 'Lỗi không xác định'));
            setDeleteModal({ isOpen: false, exam: null });
        }
    });

    // Làm mới danh sách
    const handleRefresh = async () => {
        setIsRefreshing(true);
        await refetch();
        setTimeout(() => setIsRefreshing(false), 500);
    };

    const handleDelete = (exam) => {
        setDeleteModal({ isOpen: true, exam });
    };

    const onConfirmDelete = () => {
        const { exam } = deleteModal;
        if (!exam) return;
        deleteMutation.mutate({ id: exam.id, type: exam.type, category: exam.category });
    };

    // Chuyển sang trang chỉnh sửa
    const handleEdit = (exam) => {
        if (!exam.id) {
            toast.error("Lỗi: Không tìm thấy ID của bộ đề này.");
            return;
        }
        navigate(`/exams/${exam.id}/edit`, {
            state: {
                type: exam.type,
                category: exam.category
            }
        });
    };

    // Lọc dữ liệu
    const filteredExams = exams.filter(exam => {
        const term = searchTerm.toLowerCase();
        const matchesSearch = (exam.name || '').toLowerCase().includes(term) || (exam.category || '').toLowerCase().includes(term);
        const matchesType = filterType === 'all' || exam.type === filterType;
        const matchesCategory = filterCategory === 'all' || exam.category === filterCategory;

        return matchesSearch && matchesType && matchesCategory;
    });

    // Phân trang
    const paginatedExams = filteredExams.slice(
        (currentPage - 1) * itemsPerPage,
        currentPage * itemsPerPage
    );

    // Reset trang khi filter thay đổi
    React.useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm, filterType, filterCategory]);

    // Label hiển thị
    const categoryLabel = (cat) => cat === 'co-so' ? 'Kiến thức Cơ sở' : (cat === 'chuyen-mon' ? 'Kiến thức Chuyên môn' : cat);
    const typeLabel = (type) => type === 'multiple-choice' ? 'Trắc nghiệm' : 'Tự luận';

    return (
        <div className="exam-list-page">
            {/* Header */}
            <div className="exam-header">
                <div className="header-content">
                    <h2>Quản Lý Bộ Đề</h2>
                    <p>Danh sách các bộ đề thi đã tạo trong hệ thống</p>

                    {/* Bộ lọc loại và lĩnh vực */}
                    <div className="exam-toggles">
                        <div className="toggle-group">
                            <button
                                className={`toggle-btn ${filterType === 'all' ? 'active' : ''}`}
                                onClick={() => setFilterType('all')}
                            >
                                Tất cả loại
                            </button>
                            <button
                                className={`toggle-btn ${filterType === 'multiple-choice' ? 'active' : ''}`}
                                onClick={() => setFilterType('multiple-choice')}
                            >
                                <FiCheckSquare /> Trắc nghiệm
                            </button>
                            <button
                                className={`toggle-btn ${filterType === 'essay' ? 'active' : ''}`}
                                onClick={() => setFilterType('essay')}
                            >
                                <FiEdit3 /> Tự luận
                            </button>
                        </div>

                        <div className="toggle-group">
                            <button
                                className={`toggle-btn ${filterCategory === 'all' ? 'active' : ''}`}
                                onClick={() => setFilterCategory('all')}
                            >
                                Tất cả lĩnh vực
                            </button>
                            <button
                                className={`toggle-btn ${filterCategory === 'co-so' ? 'active' : ''}`}
                                onClick={() => setFilterCategory('co-so')}
                            >
                                <FiBook /> Cơ sở
                            </button>
                            <button
                                className={`toggle-btn ${filterCategory === 'chuyen-mon' ? 'active' : ''}`}
                                onClick={() => setFilterCategory('chuyen-mon')}
                            >
                                <FiZap /> Chuyên môn
                            </button>
                        </div>
                    </div>
                </div>
                <button className="add-btn" onClick={() => navigate('/exams/create')}>
                    <FiPlus /> Tạo Bộ Đề Mới
                </button>
            </div>

            {/* Thanh công cụ */}
            <div className="controls-bar">
                <div className="exam-search-box">
                    <FiSearch className="search-icon" />
                    <input
                        type="text"
                        placeholder="Tìm kiếm bộ đề..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>

                <button
                    className={`refresh-btn ${isRefreshing ? 'spinning' : ''}`}
                    onClick={handleRefresh}
                    title="Làm mới danh sách"
                >
                    <FiRefreshCw />
                </button>
            </div>

            {/* Bảng dữ liệu */}
            <div className="table-container">
                <table className="data-table">
                    <thead>
                        <tr>
                            <th style={{ width: '30%' }}>Tên bộ đề</th>
                            <th style={{ width: '15%' }}>Phân loại</th>
                            <th style={{ width: '15%' }}>Hình thức</th>
                            <th className="text-center" style={{ width: '120px' }}>Thời gian</th>
                            <th className="text-center" style={{ width: '120px' }}>Số câu hỏi</th>
                            <th className="text-center" style={{ width: '180px' }}>Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        {isLoading ? (
                            <tr>
                                <td colSpan="6" className="text-center py-5">
                                    <div className="spinner-border text-primary" role="status">
                                        <span className="visually-hidden">Loading...</span>
                                    </div>
                                </td>
                            </tr>
                        ) : paginatedExams.length === 0 ? (
                            <tr>
                                <td colSpan="6" className="text-center empty-cell">
                                    <div className="empty-state">
                                        <FiFileText className="empty-icon" />
                                        <p>Chưa có bộ đề nào được tạo</p>
                                    </div>
                                </td>
                            </tr>
                        ) : (
                            paginatedExams.map((exam) => (
                                <tr key={exam.id}>
                                    <td className="fw-bold text-dark">{exam.name}</td>
                                    <td>
                                        <span className={`badge-category ${exam.category}`}>
                                            {categoryLabel(exam.category)}
                                        </span>
                                    </td>
                                    <td>
                                        <span className="badge-type">
                                            {typeLabel(exam.type)}
                                        </span>
                                    </td>
                                    <td className="text-center">
                                        <div className="d-flex align-items-center justify-content-center gap-1">
                                            <FiClock className="text-muted" size={14} />
                                            {exam.durationMinutes} giây
                                        </div>
                                    </td>
                                    <td className="text-center">
                                        <span className="badge-count">{exam.questions?.length || 0} câu</span>
                                    </td>
                                    <td>
                                        <div className="actions-cell">
                                            <button
                                                className="action-btn view"
                                                onClick={() => navigate(`/exams/${exam.id}`)}
                                                title="Xem chi tiết"
                                            >
                                                <FiEye />
                                            </button>
                                            <button
                                                className="action-btn edit"
                                                onClick={() => handleEdit(exam)}
                                                title="Chỉnh sửa"
                                            >
                                                <FiEdit2 />
                                            </button>
                                            <button
                                                className="action-btn delete"
                                                onClick={() => handleDelete(exam)}
                                                title="Xóa bộ đề"
                                            >
                                                <FiTrash2 />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {/* Phân trang */}
            <Pagination
                total={filteredExams.length}
                page={currentPage}
                limit={itemsPerPage}
                onPageChange={(page) => setCurrentPage(page)}
            />

            {/* Modal xác nhận xóa */}
            <ConfirmationModal
                isOpen={deleteModal.isOpen}
                onClose={() => setDeleteModal({ isOpen: false, exam: null })}
                onConfirm={onConfirmDelete}
                title="Xóa bộ đề"
                message={`Bạn có chắc chắn muốn xóa bộ đề "${deleteModal.exam?.name}"? Hành động này không thể hoàn tác.`}
                confirmLabel="Xóa ngay"
                isDanger={true}
                isLoading={deleteMutation.isPending}
            />
        </div>
    );
};

export default ExamListPage;
