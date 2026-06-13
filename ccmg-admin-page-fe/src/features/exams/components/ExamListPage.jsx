// Trang danh sách bộ đề thi
import React, { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { FiPlus, FiSearch, FiRefreshCw, FiEdit2, FiTrash2, FiClock, FiFileText, FiCheckSquare, FiEdit3, FiBook, FiZap, FiEye } from 'react-icons/fi';
import { getAllExams, deleteExam, bulkUpdateExamStatus } from '../../../services/examApi';
import ConfirmationModal from '../../../components/common/ConfirmationModal';
import Pagination from '../../../components/common/Pagination';
import SearchInput from '../../../components/common/SearchInput';
import useSearch from '../../../hooks/useSearch';
import useAppRefresh from '../../../hooks/useAppRefresh';
import useClampedPagination from '../../../hooks/useClampedPagination';
import { QUERY_KEYS } from '../../../constants/queryKeys';
import { normalizeSpaces } from '../../../utils/stringUtils';
import MobileDrawer from '../../../components/common/MobileDrawer';
import MobileFab from '../../../components/common/MobileFab';
import DataActionsMenu from '../../../components/common/DataActionsMenu';
import PageHeader from '../../../components/common/PageHeader';
import { PageAddButton, PageRefreshButton } from '../../../components/common/PageActionButton';
import RowActionButton from '../../../components/common/RowActionButton';
import QuickStatusUpdateExamModal from './QuickStatusUpdateExamModal';
import { EXAM_STATUS_LABEL_MAP, EXAM_STATUS_OPTIONS } from '../constants';
import './ExamListPage.css';

const ExamListPage = () => {
    const navigate = useNavigate();
    const { refresh, invalidate } = useAppRefresh();
    const { searchTerm, setSearchTerm, debouncedSearchTerm } = useSearch();
    const [filterType, setFilterType] = useState('all');
    const [filterCategory, setFilterCategory] = useState('all');
    const [filterStatus, setFilterStatus] = useState('active');
    const [isRefreshing, setIsRefreshing] = useState(false);

    const itemsPerPage = 10;

    const [deleteModal, setDeleteModal] = useState({ isOpen: false, exam: null });
    const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
    const [isQuickStatusModalOpen, setIsQuickStatusModalOpen] = useState(false);
    const [isBulkUpdatingStatus, setIsBulkUpdatingStatus] = useState(false);

    // Lấy danh sách bộ đề
    const { data: exams = [], isLoading } = useQuery({
        queryKey: [QUERY_KEYS.EXAMS],
        queryFn: getAllExams,
    });

    // Mutation xóa bộ đề
    const deleteMutation = useMutation({
        mutationFn: deleteExam,
        onSuccess: (response) => {
            invalidate(QUERY_KEYS.EXAMS);
            if (response?.queued) {
                toast.info(response.message || 'Đã gửi request duyệt xóa bộ đề.');
                // Làm mới cache request duyệt để màn approval phản ánh ngay thao tác vừa gửi.
                invalidate([QUERY_KEYS.APPROVAL_REQUESTS]);
            } else {
                toast.success('Đã xóa bộ đề thành công');
            }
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
        await refresh(QUERY_KEYS.EXAMS);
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

    // Chuẩn hóa trạng thái để đồng nhất dữ liệu cũ/mới trước khi lọc và hiển thị.
    const normalizeExamStatus = (value) => {
        const normalizedValue = String(value || '').trim().toLowerCase();
        if (normalizedValue === 'inactive') return 'inactive';
        if (normalizedValue === 'outdate' || normalizedValue === 'out_date') return 'outDate';
        return 'active';
    };

    // Lọc dữ liệu
    const filteredExams = exams.filter(exam => {
        const term = normalizeSpaces(debouncedSearchTerm).toLowerCase();
        const matchesSearch = normalizeSpaces(exam.name || '').toLowerCase().includes(term) || normalizeSpaces(exam.category || '').toLowerCase().includes(term);
        const matchesType = filterType === 'all' || exam.type === filterType;
        const matchesCategory = filterCategory === 'all' || exam.category === filterCategory;
        const matchesStatus = normalizeExamStatus(exam?.status) === filterStatus;

        return matchesSearch && matchesType && matchesCategory && matchesStatus;
    });

    // Phân trang dùng chung giúp reset khi filter đổi và tránh trang rỗng sau khi dữ liệu bị xóa.
    const {
        currentPage,
        setCurrentPage,
        paginatedItems: paginatedExams,
    } = useClampedPagination(filteredExams, {
        pageSize: itemsPerPage,
        resetKey: `${debouncedSearchTerm}|${filterType}|${filterCategory}|${filterStatus}`,
    });

    // Label hiển thị
    const categoryLabel = (cat) => cat === 'CO_SO' ? 'Kiến thức Cơ sở' : (cat === 'CHUYEN_MON' ? 'Kiến thức Chuyên môn' : cat);
    const typeLabel = (type) => type === 'multiple-choice' ? 'Trắc nghiệm' : 'Tự luận';
    const statusLabel = (status) => EXAM_STATUS_LABEL_MAP[normalizeExamStatus(status)] || 'Active';
    // Tạo class trạng thái riêng để dark theme giữ được màu xanh/vàng/xám theo ngữ nghĩa.
    const statusClassName = (status) => normalizeExamStatus(status).replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();
    const quickStatusCandidateExams = filteredExams.map((exam) => ({
        id: String(exam?.id || '').trim(),
        name: exam?.name || '',
        category: exam?.category || '',
        status: normalizeExamStatus(exam?.status),
    })).filter((exam) => exam.id);

    const handleBulkStatusUpdate = async ({ examIds, status }) => {
        setIsBulkUpdatingStatus(true);
        try {
            const payload = await bulkUpdateExamStatus(examIds, status);
            const data = payload?.data || payload;
            const summary = data?.summary || {};
            const updated = Number(summary.updated || 0);
            const queued = Number(summary.queued || 0);
            const skipped = Number(summary.skipped || 0);
            const failed = Number(summary.failed || 0);

            if (queued > 0) {
                toast.success(`Đã gửi duyệt: ${queued} bộ đề, ${skipped} bỏ qua, ${failed} lỗi.`);
                invalidate([QUERY_KEYS.APPROVAL_REQUESTS]);
            } else {
                toast.success(`Đã cập nhật: ${updated} bộ đề, ${skipped} bỏ qua, ${failed} lỗi.`);
            }

            invalidate(QUERY_KEYS.EXAMS);
            setIsQuickStatusModalOpen(false);
        } catch (error) {
            toast.error(error?.message || 'Không thể cập nhật trạng thái bộ đề.');
        } finally {
            setIsBulkUpdatingStatus(false);
        }
    };

    const examDataActions = [
        {
            key: 'bulk-status',
            label: isBulkUpdatingStatus ? 'Đang cập nhật trạng thái...' : 'Cập nhật trạng thái nhanh',
            icon: <FiEdit2 />,
            disabled: quickStatusCandidateExams.length === 0 || isBulkUpdatingStatus,
            onClick: () => setIsQuickStatusModalOpen(true),
        },
    ];

    return (
        <div className="exam-list-page">
            {/* Header */}
            <PageHeader
                className="exam-header"
                content={(
                    <>
                    <div className="header-content-wrapper">
                        <h2>Quản Lý Bộ Đề</h2>
                        <p>Danh sách các bộ đề thi đã tạo trong hệ thống</p>
                    </div>

                    {/* Bộ lọc loại và lĩnh vực - Desktop Only */}
                    <div className="exam-toggles desktop-only">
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
                                className={`toggle-btn ${filterCategory === 'CO_SO' ? 'active' : ''}`}
                                onClick={() => setFilterCategory('CO_SO')}
                            >
                                <FiBook /> Cơ sở
                            </button>
                            <button
                                className={`toggle-btn ${filterCategory === 'CHUYEN_MON' ? 'active' : ''}`}
                                onClick={() => setFilterCategory('CHUYEN_MON')}
                            >
                                <FiZap /> Chuyên môn
                            </button>
                        </div>

                        <div className="toggle-group">
                            {EXAM_STATUS_OPTIONS.map((option) => (
                                <button
                                    key={option.value}
                                    className={`toggle-btn ${filterStatus === option.value ? 'active' : ''}`}
                                    onClick={() => setFilterStatus(option.value)}
                                >
                                    {option.label}
                                </button>
                            ))}
                        </div>
                    </div>
                    </>
                )}
                search={(
                    <div className="desktop-only" style={{ marginTop: '1rem' }}>
                        <SearchInput
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Tìm kiếm bộ đề..."
                        />
                    </div>
                )}
                actions={(
                    <>
                    <PageRefreshButton
                        className="desktop-only"
                        icon={<FiRefreshCw />}
                        onClick={handleRefresh}
                        isLoading={isRefreshing}
                        title="Làm mới danh sách"
                    />
                    <DataActionsMenu
                        className="exam-data-actions-menu desktop-only"
                        triggerClassName="exam-data-actions-menu__trigger"
                        dropdownClassName="exam-data-actions-menu__dropdown"
                        itemClassName="exam-data-actions-menu__item"
                        chevronClassName="exam-data-actions-menu__chevron"
                        triggerLabel="Công cụ dữ liệu"
                        actions={examDataActions}
                    />
                    <PageAddButton icon={<FiPlus />} onClick={() => navigate('/exams/create')}>
                        Tạo Bộ Đề Mới
                    </PageAddButton>
                    </>
                )}
            />

            {/* Mobile Actions FAB */}
            <MobileFab
                onClick={() => setIsMobileFilterOpen(true)}
                icon={<FiSearch />}
                title="Menu Quản lý"
            />

            {/* Mobile Filter Drawer */}
            <MobileDrawer
                isOpen={isMobileFilterOpen}
                onClose={() => setIsMobileFilterOpen(false)}
                title="Quản lý Bộ đề"
            >
                <div className="drawer-section">
                    <label>Tìm kiếm bộ đề</label>
                    <SearchInput
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Nhập tên bộ đề..."
                    />
                </div>

                <div className="drawer-section">
                    <label>Loại đề thi</label>
                    <div className="d-flex flex-wrap gap-2">
                        <button className={`btn btn-sm ${filterType === 'all' ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setFilterType('all')}>Tất cả</button>
                        <button className={`btn btn-sm ${filterType === 'multiple-choice' ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setFilterType('multiple-choice')}>Trắc nghiệm</button>
                        <button className={`btn btn-sm ${filterType === 'essay' ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setFilterType('essay')}>Tự luận</button>
                    </div>
                </div>

                <div className="drawer-section">
                    <label>Lĩnh vực</label>
                    <div className="d-flex flex-wrap gap-2">
                        <button className={`btn btn-sm ${filterCategory === 'all' ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setFilterCategory('all')}>Tất cả</button>
                        <button className={`btn btn-sm ${filterCategory === 'CO_SO' ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setFilterCategory('CO_SO')}>Cơ sở</button>
                        <button className={`btn btn-sm ${filterCategory === 'CHUYEN_MON' ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setFilterCategory('CHUYEN_MON')}>Chuyên môn</button>
                    </div>
                </div>

                <div className="drawer-section">
                    <label>Trạng thái</label>
                    <div className="d-flex flex-wrap gap-2">
                        {EXAM_STATUS_OPTIONS.map((option) => (
                            <button
                                key={option.value}
                                className={`btn btn-sm ${filterStatus === option.value ? 'btn-primary' : 'btn-outline-secondary'}`}
                                onClick={() => setFilterStatus(option.value)}
                            >
                                {option.label}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="drawer-actions">
                    <button
                        className="btn btn-primary w-100 mb-2"
                        onClick={() => {
                            navigate('/exams/create');
                            setIsMobileFilterOpen(false);
                        }}
                    >
                        <FiPlus /> Tạo Bộ Đề Mới
                    </button>
                    <button
                        className="btn btn-outline-primary w-100 mb-2"
                        onClick={() => {
                            setIsQuickStatusModalOpen(true);
                            setIsMobileFilterOpen(false);
                        }}
                        disabled={quickStatusCandidateExams.length === 0 || isBulkUpdatingStatus}
                    >
                        <FiEdit2 /> Cập nhật trạng thái nhanh
                    </button>

                    <button className="drawer-btn refresh text-center justify-content-center" onClick={() => {
                        handleRefresh();
                        setIsMobileFilterOpen(false);
                    }}>
                        <FiRefreshCw className={isRefreshing ? 'spin-icon' : ''} /> Làm mới danh sách
                    </button>
                </div>
            </MobileDrawer>

            {/* Bảng dữ liệu */}
            <div className="table-container">
                <table className="data-table">
                    <thead>
                        <tr>
                            <th style={{ width: '30%' }}>Tên bộ đề</th>
                            <th style={{ width: '15%' }}>Phân loại</th>
                            <th style={{ width: '15%' }}>Hình thức</th>
                            <th className="text-center" style={{ width: '120px' }}>Trạng thái</th>
                            <th className="text-center" style={{ width: '120px' }}>Thời gian</th>
                            <th className="text-center" style={{ width: '120px' }}>Số câu hỏi</th>
                            <th className="text-center" style={{ width: '180px' }}>Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        {isLoading ? (
                            <tr>
                                <td colSpan="7" className="text-center py-5">
                                    <div className="spinner-border text-primary" role="status">
                                        <span className="visually-hidden">Loading...</span>
                                    </div>
                                </td>
                            </tr>
                        ) : paginatedExams.length === 0 ? (
                            <tr>
                                <td colSpan="7" className="text-center empty-cell">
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
                                        <span className={`status-badge status-${statusClassName(exam.status)}`}>
                                            {statusLabel(exam.status)}
                                        </span>
                                    </td>
                                    <td className="text-center">
                                        <div className="d-flex align-items-center justify-content-center gap-1">
                                            <FiClock className="text-muted" size={14} />
                                            {exam.time || exam.durationMinutes} giây
                                        </div>
                                    </td>
                                    <td className="text-center">
                                        <span className="badge-count">{exam.questions?.length || 0} câu</span>
                                    </td>
                                    <td>
                                        <div className="actions-cell">
                                            <RowActionButton
                                                variant="view"
                                                icon={<FiEye />}
                                                title="Xem chi tiết"
                                                onClick={() => navigate(`/exams/${exam.id}`)}
                                            />
                                            <RowActionButton
                                                variant="edit"
                                                icon={<FiEdit2 />}
                                                title="Chỉnh sửa"
                                                onClick={() => handleEdit(exam)}
                                            />
                                            <RowActionButton
                                                variant="delete"
                                                icon={<FiTrash2 />}
                                                title="Xóa bộ đề"
                                                onClick={() => handleDelete(exam)}
                                            />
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

            <QuickStatusUpdateExamModal
                isOpen={isQuickStatusModalOpen}
                exams={quickStatusCandidateExams}
                isSubmitting={isBulkUpdatingStatus}
                onClose={() => setIsQuickStatusModalOpen(false)}
                onSubmit={handleBulkStatusUpdate}
            />
        </div>
    );
};

export default ExamListPage;
