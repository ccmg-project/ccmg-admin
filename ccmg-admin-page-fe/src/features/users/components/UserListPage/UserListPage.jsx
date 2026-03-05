// Trang quản lý danh sách người dùng - có tìm kiếm, phân trang
import React, { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { FiUsers, FiUserCheck, FiUserX } from 'react-icons/fi';
import './UserListPage.css';

// Components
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
import { normalizeSpaces } from '../../../../utils/stringUtils';

// API
import Pagination from '../../../../components/common/Pagination';
import { fetchUsers, deleteUser, updateUser } from '../../../../services/userApi';

const UserListPage = () => {
    // Thống kê người dùng
    const [stats, setStats] = useState([
        { label: 'Tổng người dùng', value: 0, color: 'primary', icon: <FiUsers /> },
        { label: 'Đang hoạt động', value: 0, color: 'success', icon: <FiUserCheck /> },
        { label: 'Ngừng hoạt động', value: 0, color: 'secondary', icon: <FiUserX /> },
    ]);

    // State cho việc xử lý client-side
    const { searchTerm, setSearchTerm, debouncedSearchTerm } = useSearch();
    const [currentPage, setCurrentPage] = useState(1);
    const ITEMS_PER_PAGE = 10;
    const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);

    // State cho modal
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedUser, setSelectedUser] = useState(null);
    const [isViewMode, setIsViewMode] = useState(false);
    const [deleteModal, setDeleteModal] = useState({ isOpen: false, user: null });
    const [isDeleting, setIsDeleting] = useState(false);

    const { refresh, invalidate } = useAppRefresh();

    // Query lấy TOÀN BỘ danh sách người dùng (đặt limit lớn)
    const { data: responseData, isLoading } = useQuery({
        queryKey: [QUERY_KEYS.USERS, 'all'],
        queryFn: async () => {
            const data = await fetchUsers({ limit: 1000, page: 1 });
            return data;
        },
    });

    const allUsers = responseData?.data || [];

    // Lọc và Phân trang Client-side (Chỉ theo Tên người dùng)
    const filteredUsers = useMemo(() => {
        if (!debouncedSearchTerm.trim()) return allUsers;

        const lowerSearch = normalizeSpaces(debouncedSearchTerm).toLowerCase();
        return allUsers.filter(user =>
            (user.userName && normalizeSpaces(user.userName).toLowerCase().includes(lowerSearch))
        );
    }, [allUsers, debouncedSearchTerm]);

    const totalPages = Math.ceil(filteredUsers.length / ITEMS_PER_PAGE);
    const paginatedUsers = filteredUsers.slice(
        (currentPage - 1) * ITEMS_PER_PAGE,
        currentPage * ITEMS_PER_PAGE
    );

    // Reset trang khi tìm kiếm
    useEffect(() => {
        setCurrentPage(1);
    }, [debouncedSearchTerm]);

    // Cập nhật thống kê khi data thay đổi
    useEffect(() => {
        if (responseData?.pagination) {
            setStats(prev => [
                { ...prev[0], value: allUsers.length }, // Tổng số thực tế load về
                { ...prev[1], value: '-' },
                { ...prev[2], value: '-' }
            ]);
        }
    }, [responseData, allUsers.length]);

    // Handler chuyển trang
    const handlePageChange = (newPage) => {
        setCurrentPage(newPage);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    // Làm mới danh sách
    const handleRefresh = () => refresh([QUERY_KEYS.USERS]);

    // Mở modal chỉnh sửa
    const handleEdit = (user) => {
        setSelectedUser(user);
        setIsViewMode(false);
        setIsModalOpen(true);
    };

    // Mở modal xem chi tiết
    const handleView = (user) => {
        setSelectedUser(user);
        setIsViewMode(true);
        setIsModalOpen(true);
    };

    // Lưu thay đổi
    const handleSaveUser = async (formData) => {
        try {
            if (selectedUser) {
                await updateUser(selectedUser.id, formData);
                toast.success('Cập nhật thông tin thành công');
            }
            setIsModalOpen(false);
            setSelectedUser(null);
            invalidate([QUERY_KEYS.USERS]);
        } catch (error) {
            console.error(error);
            toast.error('Có lỗi xảy ra: ' + error.message);
        }
    };

    // Mở modal xác nhận xóa
    const handleDelete = (user) => {
        setDeleteModal({ isOpen: true, user });
    };

    // Xác nhận xóa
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
            toast.error('Không thể xóa người dùng: ' + error.message);
            setDeleteModal({ isOpen: false, user: null });
        } finally {
            setIsDeleting(false);
        }
    };

    return (
        <div className="user-management-page">
            {/* Header */}
            <div className="page-header">
                <div className="header-content">
                    <h2>Quản Lý Người Dùng</h2>
                    <p>Theo dõi và quản lý tài khoản thành viên hệ thống</p>
                </div>
            </div>

            {/* Thống kê */}
            <UserStats stats={stats} />

            {/* Bộ lọc & Tìm kiếm */}
            <UserFilter
                onRefresh={handleRefresh}
                searchTerm={searchTerm}
                onSearchChange={setSearchTerm}
            />

            {/* Mobile Actions FAB */}
            <MobileFab
                onClick={() => setIsMobileFilterOpen(true)}
                icon={<FiUsers />}
                title="Menu Quản lý"
            />

            {/* Mobile Filter Drawer */}
            <MobileDrawer
                isOpen={isMobileFilterOpen}
                onClose={() => setIsMobileFilterOpen(false)}
                title="Quản lý Người dùng"
            >
                <div className="drawer-section">
                    <label>Tìm kiếm thành viên</label>
                    <SearchInput
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Nhập tên người dùng..."
                    />
                </div>

                <div className="drawer-actions">
                    <button className="drawer-btn refresh" onClick={() => {
                        handleRefresh();
                        setIsMobileFilterOpen(false);
                    }}>
                        Làm mới danh sách
                    </button>
                </div>
            </MobileDrawer>

            {/* Bảng danh sách */}
            {isLoading ? (
                <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '400px', background: 'white', borderRadius: '20px', boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.05)' }}>
                    <div className="spinner-border text-primary" role="status">
                        <span className="visually-hidden">Đang tải...</span>
                    </div>
                </div>
            ) : (
                <>
                    <UserTable
                        users={paginatedUsers}
                        onEdit={handleEdit}
                        onDelete={handleDelete}
                        onView={handleView}
                    />

                    {/* Phân trang */}
                    <Pagination
                        total={filteredUsers.length}
                        page={currentPage}
                        limit={ITEMS_PER_PAGE}
                        onPageChange={handlePageChange}
                    />
                </>
            )}

            {/* Modal chỉnh sửa */}
            <UserModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSubmit={handleSaveUser}
                initialData={selectedUser}
                isViewMode={isViewMode}
            />

            {/* Modal xác nhận xóa */}
            <ConfirmationModal
                isOpen={deleteModal.isOpen}
                onClose={() => setDeleteModal({ isOpen: false, user: null })}
                onConfirm={onConfirmDelete}
                title="Xóa người dùng"
                message={`Bạn có chắc chắn muốn xóa người dùng "${deleteModal.user?.userName || deleteModal.user?.name || 'này'}"? Hành động này không thể hoàn tác.`}
                confirmLabel="Xóa người dùng"
                isDanger={true}
                isLoading={isDeleting}
            />
        </div>
    );
};

export default UserListPage;
