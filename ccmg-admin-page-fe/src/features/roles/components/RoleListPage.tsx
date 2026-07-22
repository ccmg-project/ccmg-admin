import React from 'react';
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { Button, Card, Input, Space } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import PageHeader from '../../../components/common/PageHeader';
import ConfirmationModal from '../../../components/common/ConfirmationModal';
import { createRole, deleteRole, fetchRoles, updateRole } from 'features/roles/api/adminAccessApi';
import type { RoleFormValues, RoleItem } from '../types';
import RoleTable from './RoleTable';
import RoleFormModal from './Modals/RoleFormModal';
import PermissionDrawer from './Modals/PermissionDrawer';

const getErrorMessage = (error: unknown, fallback: string) => (
  error instanceof Error ? error.message || fallback : fallback
);

const RoleListPage = () => {
  const [searchTerm, setSearchTerm] = React.useState('');
  const [isFormModalOpen, setIsFormModalOpen] = React.useState(false);
  const [isPermissionDrawerOpen, setIsPermissionDrawerOpen] = React.useState(false);
  const [selectedRole, setSelectedRole] = React.useState<RoleItem | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);
  const [deleteModal, setDeleteModal] = React.useState<{ isOpen: boolean; role: RoleItem | null }>({
    isOpen: false,
    role: null,
  });

  const { data: roles, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['roles'],
    queryFn: fetchRoles,
  });

  const filteredRoles = React.useMemo(() => {
    if (!searchTerm) return roles || [];
    const lowerTerm = searchTerm.toLowerCase();
    return (roles || []).filter(
      (role) =>
        role.name.toLowerCase().includes(lowerTerm) ||
        (role.description && role.description.toLowerCase().includes(lowerTerm))
    );
  }, [roles, searchTerm]);

  const handleCreate = () => {
    setSelectedRole(null);
    setIsFormModalOpen(true);
  };

  const handleEdit = (role: RoleItem) => {
    setSelectedRole(role);
    setIsFormModalOpen(true);
  };

  const handleViewPermissions = (role: RoleItem) => {
    setSelectedRole(role);
    setIsPermissionDrawerOpen(true);
  };

  const handleDelete = (role: RoleItem) => {
    setDeleteModal({ isOpen: true, role });
  };

  const handleSaveRole = async (values: RoleFormValues) => {
    setIsSaving(true);
    try {
      if (selectedRole) {
        await updateRole(selectedRole.id, values);
        toast.success('Cập nhật vai trò thành công');
      } else {
        await createRole(values);
        toast.success('Tạo vai trò thành công');
      }
      refetch();
      setIsFormModalOpen(false);
      setSelectedRole(null);
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Có lỗi xảy ra khi lưu vai trò'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteModal.role) return;
    setIsSaving(true);
    try {
      await deleteRole(deleteModal.role.id);
      toast.success('Xóa vai trò thành công');
      refetch();
      setDeleteModal({ isOpen: false, role: null });
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Có lỗi xảy ra khi xóa vai trò'));
      setDeleteModal({ isOpen: false, role: null });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="user-management-page" style={{ padding: '24px' }}>
      <PageHeader
        title="Quản Lý Vai Trò"
        description="Tạo và phân quyền cho các nhóm vai trò trong hệ thống"
      />

      <Card
        className="data-container-card"
        bordered={false}
        styles={{ body: { padding: 0 } }}
        style={{ borderRadius: 8, boxShadow: '0 2px 8px rgba(0,0,0,0.04)', overflow: 'hidden' }}
      >
        <div style={{ padding: '16px 24px', borderBottom: '1px solid #f0f0f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Space.Compact style={{ width: 300 }}>
            <Input
              placeholder="Tìm kiếm vai trò..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              allowClear
            />
            <Button
              icon={<ReloadOutlined />}
              onClick={() => refetch()}
              loading={isFetching}
              title="Làm mới"
            />
          </Space.Compact>

          <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
            Tạo Vai Trò
          </Button>
        </div>

        <RoleTable
          roles={filteredRoles}
          loading={isLoading}
          onEdit={handleEdit}
          onDelete={handleDelete}
          onViewPermissions={handleViewPermissions}
        />
      </Card>

      <RoleFormModal
        isOpen={isFormModalOpen}
        onClose={() => setIsFormModalOpen(false)}
        onSubmit={handleSaveRole}
        initialData={selectedRole}
        isSaving={isSaving}
      />

      <PermissionDrawer
        isOpen={isPermissionDrawerOpen}
        onClose={() => setIsPermissionDrawerOpen(false)}
        role={selectedRole}
        onSuccess={() => refetch()}
      />

      <ConfirmationModal
        isOpen={deleteModal.isOpen}
        onClose={() => setDeleteModal({ isOpen: false, role: null })}
        onConfirm={handleConfirmDelete}
        title="Xóa vai trò"
        message={`Bạn có chắc chắn muốn xóa vai trò "${deleteModal.role?.name}"? Hệ thống không thể xóa vai trò đang được gán cho người dùng.`}
        confirmLabel="Xóa vai trò"
        isDanger
        isLoading={isSaving}
      />
    </div>
  );
};

export default RoleListPage;
