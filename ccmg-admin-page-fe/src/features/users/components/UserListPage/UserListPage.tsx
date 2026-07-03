// Trang quản lý người dùng dùng Ant Design để giảm markup/CSS thủ công và giữ logic server-side pagination.
import React from 'react';
import { CheckCircleOutlined, ReloadOutlined, StopOutlined, UserOutlined, UsergroupAddOutlined } from '@ant-design/icons';
import { Button, Drawer, FloatButton, Select, Space, Card } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import './UserListPage.css';

import UserStats from './UserStats';
import UserFilter, { PLATFORM_OPTIONS } from './UserFilter';
import UserTable from './UserTable';
import EffectivePermissionsModal from './EffectivePermissionsModal';
import UserModal from '../UserModal/UserModal';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';
import SearchInput from '../../../../components/common/SearchInput';
import PageHeader from '../../../../components/common/PageHeader';
import useSearch from '../../../../hooks/useSearch';
import useAppRefresh from '../../../../hooks/useAppRefresh';
import { QUERY_KEYS } from '../../../../constants/queryKeys';
import Pagination from '../../../../components/common/Pagination';
import { deleteUser, fetchUsers, updateUser } from '../../../../services/userApi';
import type {
  UserFormValues,
  UserItem,
  UserListResponse,
  UserPagination,
  UserPlatformFilter,
  UserStatsItem,
  UserSummary,
} from '../../types';

const ITEMS_PER_PAGE = 10;

const DEFAULT_PAGINATION: UserPagination = { total: 0, page: 1, limit: ITEMS_PER_PAGE };
const DEFAULT_SUMMARY: UserSummary = { total: 0, active: 0, inactive: 0 };

const getErrorMessage = (error: unknown, fallbackMessage: string) => (
  error instanceof Error ? error.message : fallbackMessage
);

const UserListPage = () => {
  const [currentPage, setCurrentPage] = React.useState(1);
  const [platformFilter, setPlatformFilter] = React.useState<UserPlatformFilter>('all');
  const [isMobileFilterOpen, setIsMobileFilterOpen] = React.useState(false);
  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [selectedUser, setSelectedUser] = React.useState<UserItem | null>(null);
  const [isViewMode, setIsViewMode] = React.useState(false);
  const [permissionsModal, setPermissionsModal] = React.useState<{ isOpen: boolean; user: UserItem | null }>({
    isOpen: false,
    user: null,
  });
  const [deleteModal, setDeleteModal] = React.useState<{ isOpen: boolean; user: UserItem | null }>({
    isOpen: false,
    user: null,
  });
  const [isDeleting, setIsDeleting] = React.useState(false);

  const { searchTerm, setSearchTerm, debouncedSearchTerm } = useSearch();
  const { refresh, invalidate } = useAppRefresh();

  const { data: responseData, isLoading, isFetching } = useQuery<UserListResponse>({
    // Query key bám theo page/search/platform để cache từng lát dữ liệu server-side rõ ràng.
    queryKey: [QUERY_KEYS.USERS, currentPage, ITEMS_PER_PAGE, debouncedSearchTerm, platformFilter],
    queryFn: async () => fetchUsers({
      page: currentPage,
      limit: ITEMS_PER_PAGE,
      search: debouncedSearchTerm?.trim() || undefined,
      platform: platformFilter !== 'all' ? platformFilter : undefined,
    }) as Promise<UserListResponse>,
  });

  const users = responseData?.data || [];
  const pagination = responseData?.pagination || DEFAULT_PAGINATION;
  const summary = responseData?.summary || DEFAULT_SUMMARY;

  const stats = React.useMemo<UserStatsItem[]>(() => [
    { label: 'Tổng người dùng', value: summary.total, color: 'primary', icon: <UsergroupAddOutlined /> },
    { label: 'Đang hoạt động', value: summary.active, color: 'success', icon: <CheckCircleOutlined /> },
    { label: 'Ngừng hoạt động', value: summary.inactive, color: 'secondary', icon: <StopOutlined /> },
  ], [summary.active, summary.inactive, summary.total]);

  React.useEffect(() => {
    // Khi đổi bộ lọc hoặc từ khóa, quay về trang đầu để tránh gọi page không còn dữ liệu.
    setCurrentPage(1);
  }, [debouncedSearchTerm, platformFilter]);

  const handlePageChange = (newPage: number) => {
    setCurrentPage(newPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRefresh = () => refresh([QUERY_KEYS.USERS]);

  const handleEdit = (user: UserItem) => {
    setSelectedUser(user);
    setIsViewMode(false);
    setIsModalOpen(true);
  };

  const handleView = (user: UserItem) => {
    setSelectedUser(user);
    setIsViewMode(true);
    setIsModalOpen(true);
  };

  const handleViewPermissions = (user: UserItem) => {
    setPermissionsModal({ isOpen: true, user });
  };

  const handleSaveUser = async (formData: Partial<UserFormValues>) => {
    if (!selectedUser?.id) return;
    try {
      await updateUser(selectedUser.id, formData);
      toast.success('Cập nhật thông tin thành công');
      setIsModalOpen(false);
      setSelectedUser(null);
      invalidate([QUERY_KEYS.USERS]);
    } catch (error) {
      toast.error(`Có lỗi xảy ra: ${getErrorMessage(error, 'Không thể cập nhật người dùng.')}`);
    }
  };

  const handleDelete = (user: UserItem) => {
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
      toast.error(`Không thể xóa người dùng: ${getErrorMessage(error, 'Lỗi không xác định')}`);
      setDeleteModal({ isOpen: false, user: null });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="user-management-page" style={{ padding: '24px' }}>
      <PageHeader
        className="page-header-minimal"
        title="Quản Lý Người Dùng"
        description={<>Theo dõi và quản lý tài khoản thành viên hệ thống (Tổng: <strong style={{ color: 'var(--color-primary)' }}>{summary.total}</strong> người dùng)</>}
      />

      <Card 
        className="data-container-card table-container" 
        bordered={false}
        styles={{ body: { padding: 0 } }}
        style={{ borderRadius: 8, boxShadow: '0 2px 8px rgba(0,0,0,0.04)', overflow: 'hidden' }}
      >
        <div style={{ padding: '16px 24px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <UserFilter
            onRefresh={handleRefresh}
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            platformFilter={platformFilter}
            onPlatformFilterChange={setPlatformFilter}
            isRefreshing={isFetching}
          />
        </div>

        <UserTable
          users={users}
          loading={isLoading}
          onEdit={handleEdit}
          onDelete={handleDelete}
          onView={handleView}
          onViewPermissions={handleViewPermissions}
        />

        <div style={{ padding: '16px 24px', display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid var(--border-color)' }}>
          <Pagination
            total={pagination.total}
            page={currentPage}
            limit={ITEMS_PER_PAGE}
            onPageChange={handlePageChange}
          />
        </div>
      </Card>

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

      <EffectivePermissionsModal
        isOpen={permissionsModal.isOpen}
        onClose={() => setPermissionsModal({ isOpen: false, user: null })}
        userId={permissionsModal.user?.id || null}
        userName={permissionsModal.user?.name || null}
      />
    </div>
  );
};

export default UserListPage;
