// Trang quản lý danh sách người dùng - có tìm kiếm, phân trang
import React, { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { FiUsers, FiUserCheck, FiUserX } from 'react-icons/fi';
import './UserListPage.css';

// Components
import UserStats from './UserStats';
import UserFilter from './UserFilter';
import UserTable from './UserTable';
import UserModal from '../UserModal/UserModal';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';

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

    // Params tìm kiếm & phân trang
    const [params, setParams] = useState({ page: 1, limit: 10, search: '' });

    // State cho modal
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedUser, setSelectedUser] = useState(null);
    const [isViewMode, setIsViewMode] = useState(false);
    const [deleteModal, setDeleteModal] = useState({ isOpen: false, user: null });
    const [isDeleting, setIsDeleting] = useState(false);

    const queryClient = useQueryClient();

    // Query lấy danh sách
    const { data: responseData, isLoading } = useQuery({
        queryKey: ['users', params],
        queryFn: async () => {
            const data = await fetchUsers(params);
            return data;
        },
        keepPreviousData: true,
        staleTime: 5000,
    });

    const users = responseData?.data || [];
    const totalUsers = responseData?.pagination?.total || 0;

    // Cập nhật thống kê khi data thay đổi
    useEffect(() => {
        if (responseData?.pagination) {
            setStats(prev => [
                { ...prev[0], value: responseData.pagination.total },
                { ...prev[1], value: '-' },
                { ...prev[2], value: '-' }
            ]);
        }
    }, [responseData]);

    // Handler tìm kiếm
    const handleSearch = (term) => {
        setParams(prev => ({ ...prev, search: term, page: 1 }));
    };

    // Handler chuyển trang
    const handlePageChange = (newPage) => {
        setParams(prev => ({ ...prev, page: newPage }));
    };

    // Làm mới danh sách
    const handleRefresh = async () => {
        toast.info('Đang làm mới dữ liệu...');
        await queryClient.invalidateQueries({ queryKey: ['users'] });
    };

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
            queryClient.invalidateQueries({ queryKey: ['users'] });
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
            queryClient.invalidateQueries({ queryKey: ['users'] });
            setDeleteModal({ isOpen: false, user: null });
        } catch (error) {
            console.error(error);
            toast.error('Không thể xóa người dùng: ' + error.message);
            setDeleteModal({ isOpen: false, user: null });
        } finally {
            setIsDeleting(false);
        }
    };

    if (isLoading) {
        return (
            <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '400px' }}>
                <div className="spinner-border text-primary" role="status">
                    <span className="visually-hidden">Đang tải...</span>
                </div>
            </div>
        );
    }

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
                onSearch={handleSearch}
            />

            {/* Bảng danh sách */}
            <UserTable
                users={users}
                onEdit={handleEdit}
                onDelete={handleDelete}
                onView={handleView}
            />

            {/* Phân trang */}
            <Pagination
                total={totalUsers}
                page={params.page}
                limit={params.limit}
                onPageChange={handlePageChange}
            />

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
