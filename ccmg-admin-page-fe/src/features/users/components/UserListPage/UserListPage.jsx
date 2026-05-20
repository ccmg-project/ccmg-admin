// Trang quản lý danh sách người dùng: tìm kiếm, lọc nền tảng, phân trang, xem, sửa, xóa.
import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { FiUserCheck, FiUserX, FiUsers } from 'react-icons/fi';
import './UserListPage.css';

import UserStats from './UserStats';
import UserFilter from './UserFilter';
import UserTable from './UserTable';
import UserModal from '../UserModal/UserModal';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';
import MobileDrawer from '../../../../components/common/MobileDrawer';
import MobileFab from '../../../../components/common/MobileFab';
import SearchInput from '../../../../components/common/SearchInput';
import useSearch from '../../../../hooks/useSearch';
import useAppRefresh from '../../../../hooks/useAppRefresh';
import { QUERY_KEYS } from '../../../../constants/queryKeys';
import Pagination from '../../../../components/common/Pagination';
import { deleteUser, fetchUsers, updateUser } from '../../../../services/userApi';

const ITEMS_PER_PAGE = 10;
const PLATFORM_FILTER_OPTIONS = [
    { value: 'all', label: 'Tất cả nền tảng' },
    { value: 'zalo', label: 'Zalo' },
    { value: 'flutter', label: 'Flutter App' },
];

const UserListPage = () => {
    const [stats, setStats] = useState([
        { label: 'Tổng người dùng', value: 0, color: 'primary', icon: <FiUsers /> },
        { label: 'Đang hoạt động', value: 0, color: 'success', icon: <FiUserCheck /> },
        { label: 'Ngừng hoạt động', value: 0, color: 'secondary', icon: <FiUserX /> },
    ]);
    const [currentPage, setCurrentPage] = useState(1);
    const [platformFilter, setPlatformFilter] = useState('all');
    const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedUser, setSelectedUser] = useState(null);
    const [isViewMode, setIsViewMode] = useState(false);
    const [deleteModal, setDeleteModal] = useState({ isOpen: false, user: null });
    const [isDeleting, setIsDeleting] = useState(false);

    const { searchTerm, setSearchTerm, debouncedSearchTerm } = useSearch();
    const { refresh, invalidate } = useAppRefresh();

    const { data: responseData, isLoading } = useQuery({
        // Tách key theo page/search/platform để cache đúng từng biến thể dữ liệu.
        queryKey: [QUERY_KEYS.USERS, currentPage, ITEMS_PER_PAGE, debouncedSearchTerm, platformFilter],
        queryFn: async () =>
            fetchUsers({
                page: currentPage,
                limit: ITEMS_PER_PAGE,
                search: debouncedSearchTerm?.trim() || undefined,
                platform: platformFilter !== 'all' ? platformFilter : undefined,
            }),
    });

    const users = responseData?.data || [];
    const pagination = responseData?.pagination || { total: 0, page: 1, limit: ITEMS_PER_PAGE };
    const summary = responseData?.summary || { total: 0, active: 0, inactive: 0 };

    useEffect(() => {
        setCurrentPage(1);
    }, [debouncedSearchTerm, platformFilter]);

    useEffect(() => {
        // Đồng bộ số liệu thống kê từ backend để tránh lệch khi dữ liệu lớn.
        setStats([
            { label: 'Tổng người dùng', value: summary.total, color: 'primary', icon: <FiUsers /> },
            { label: 'Đang hoạt động', value: summary.active, color: 'success', icon: <FiUserCheck /> },
            { label: 'Ngừng hoạt động', value: summary.inactive, color: 'secondary', icon: <FiUserX /> },
        ]);
    }, [summary.active, summary.inactive, summary.total]);

    const handlePageChange = (newPage) => {
        setCurrentPage(newPage);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleRefresh = () => refresh([QUERY_KEYS.USERS]);

    const handleEdit = (user) => {
        setSelectedUser(user);
        setIsViewMode(false);
        setIsModalOpen(true);
    };

    const handleView = (user) => {
        setSelectedUser(user);
        setIsViewMode(true);
        setIsModalOpen(true);
    };

    const handleSaveUser = async (formData) => {
        if (!selectedUser?.id) return;
        try {
            await updateUser(selectedUser.id, formData);
            toast.success('Cập nhật thông tin thành công');
            setIsModalOpen(false);
            setSelectedUser(null);
            invalidate([QUERY_KEYS.USERS]);
        } catch (error) {
            console.error(error);
            toast.error(`Có lỗi xảy ra: ${error.message}`);
        }
    };

    const handleDelete = (user) => {
        setDeleteModal({ isOpen: true, user });
    };

    const onConfirmDelete = async () => {
        const { user } = deleteModal;
        if (!user) return;

        setIsDeleting(true);
        try {
            await deleteUser(user.id);
            toast.success('Xóa người dùng thành công');
            invalidate([QUERY_KEYS.USERS]);
            setDeleteModal({ isOpen: false, user: null });
        } catch (error) {
            console.error(error);
            toast.error(`Không thể xóa người dùng: ${error.message}`);
            setDeleteModal({ isOpen: false, user: null });
        } finally {
            setIsDeleting(false);
        }
    };

    return (
        <div className="user-management-page">
            <div className="page-header">
                <div className="header-content">
                    <h2>Quản Lý Người Dùng</h2>
                    <p>Theo dõi và quản lý tài khoản thành viên hệ thống</p>
                </div>
            </div>

            <UserStats stats={stats} />

            <UserFilter
                onRefresh={handleRefresh}
                searchTerm={searchTerm}
                onSearchChange={setSearchTerm}
                platformFilter={platformFilter}
                onPlatformFilterChange={setPlatformFilter}
            />

            <MobileFab onClick={() => setIsMobileFilterOpen(true)} icon={<FiUsers />} title="Menu quản lý" />

            <MobileDrawer
                isOpen={isMobileFilterOpen}
                onClose={() => setIsMobileFilterOpen(false)}
                title="Quản lý người dùng"
            >
                <div className="drawer-section">
                    <label>Tìm kiếm thành viên</label>
                    <SearchInput
                        value={searchTerm}
                        onChange={(event) => setSearchTerm(event.target.value)}
                        placeholder="Nhập tên, email hoặc số điện thoại..."
                    />
                </div>

                <div className="drawer-section">
                    <label>Lọc nền tảng</label>
                    <select
                        className="platform-filter-select"
                        value={platformFilter}
                        onChange={(event) => setPlatformFilter(event.target.value)}
                        aria-label="Lọc theo nền tảng trên mobile"
                    >
                        {PLATFORM_FILTER_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="drawer-actions">
                    <button
                        className="drawer-btn refresh"
                        onClick={() => {
                            handleRefresh();
                            setIsMobileFilterOpen(false);
                        }}
                    >
                        Làm mới danh sách
                    </button>
                </div>
            </MobileDrawer>

            {isLoading ? (
                <div
                    className="d-flex justify-content-center align-items-center"
                    style={{
                        minHeight: '400px',
                        background: 'white',
                        borderRadius: '20px',
                        boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.05)',
                    }}
                >
                    <div className="spinner-border text-primary" role="status">
                        <span className="visually-hidden">Đang tải...</span>
                    </div>
                </div>
            ) : (
                <>
                    <UserTable users={users} onEdit={handleEdit} onDelete={handleDelete} onView={handleView} />
                    <Pagination
                        total={pagination.total}
                        page={currentPage}
                        limit={ITEMS_PER_PAGE}
                        onPageChange={handlePageChange}
                    />
                </>
            )}

            <UserModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSubmit={handleSaveUser}
                initialData={selectedUser}
                isViewMode={isViewMode}
            />

            <ConfirmationModal
                isOpen={deleteModal.isOpen}
                onClose={() => setDeleteModal({ isOpen: false, user: null })}
                onConfirm={onConfirmDelete}
                title="Xóa người dùng"
                message={`Bạn có chắc chắn muốn xóa người dùng "${deleteModal.user?.name || 'này'}"? Hành động này không thể hoàn tác.`}
                confirmLabel="Xóa người dùng"
                isDanger
                isLoading={isDeleting}
            />
        </div>
    );
};

export default UserListPage;
