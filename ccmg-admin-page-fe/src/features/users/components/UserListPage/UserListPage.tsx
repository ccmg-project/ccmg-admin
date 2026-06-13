// Trang quản lý người dùng dùng Ant Design để giảm markup/CSS thủ công và giữ logic server-side pagination.
import React from 'react';
import { CheckCircleOutlined, ReloadOutlined, StopOutlined, UserOutlined, UsergroupAddOutlined } from '@ant-design/icons';
import { Button, Drawer, FloatButton, Select, Space } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import './UserListPage.css';

import UserStats from './UserStats';
import UserFilter, { PLATFORM_OPTIONS } from './UserFilter';
import UserTable from './UserTable';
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
    <div className="user-management-page">
      <PageHeader
        className="page-header"
        infoClassName="header-content"
        title="Quản Lý Người Dùng"
        description="Theo dõi và quản lý tài khoản thành viên hệ thống"
      />

      <UserStats stats={stats} />

      <UserFilter
        onRefresh={handleRefresh}
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        platformFilter={platformFilter}
        onPlatformFilterChange={setPlatformFilter}
        isRefreshing={isFetching}
      />

      <FloatButton
        className="user-mobile-fab"
        icon={<UserOutlined />}
        tooltip="Menu quản lý"
        onClick={() => setIsMobileFilterOpen(true)}
      />

      <Drawer
        open={isMobileFilterOpen}
        onClose={() => setIsMobileFilterOpen(false)}
        title="Quản lý người dùng"
        placement="bottom"
        height="auto"
      >
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          {/* Mobile dùng cùng state với desktop để không tạo thêm nguồn dữ liệu lọc. */}
          <SearchInput
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Nhập tên, email hoặc số điện thoại..."
          />

          <Select<UserPlatformFilter>
            value={platformFilter}
            options={PLATFORM_OPTIONS}
            onChange={setPlatformFilter}
            aria-label="Lọc theo nền tảng trên mobile"
            style={{ width: '100%' }}
          />

          <Button
            block
            icon={<ReloadOutlined />}
            loading={isFetching}
            onClick={() => {
              handleRefresh();
              setIsMobileFilterOpen(false);
            }}
          >
            Làm mới danh sách
          </Button>
        </Space>
      </Drawer>

      <UserTable
        users={users}
        loading={isLoading}
        onEdit={handleEdit}
        onDelete={handleDelete}
        onView={handleView}
      />

      <Pagination
        total={pagination.total}
        page={currentPage}
        limit={ITEMS_PER_PAGE}
        onPageChange={handlePageChange}
      />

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
