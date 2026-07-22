import React from 'react';
import { Button, Checkbox, Collapse, Drawer, Space, Spin, Typography, theme } from 'antd';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { fetchPermissions, getRolePermissions, replaceRolePermissions } from 'features/roles/api/adminAccessApi';
import type { PermissionItem, RoleItem } from '../../types';

type PermissionDrawerProps = {
  isOpen: boolean;
  onClose: () => void;
  role: RoleItem | null;
  onSuccess: () => void;
};

const groupPermissions = (permissions: PermissionItem[]) => {
  return permissions.reduce((acc, curr) => {
    const group = curr.group || 'Khác';
    if (!acc[group]) acc[group] = [];
    acc[group].push(curr);
    return acc;
  }, {} as Record<string, PermissionItem[]>);
};

const getErrorMessage = (error: unknown, fallback: string) => (
  error instanceof Error ? error.message || fallback : fallback
);

const PermissionDrawer = ({ isOpen, onClose, role, onSuccess }: PermissionDrawerProps) => {
  const { token } = theme.useToken();
  const queryClient = useQueryClient();
  const [selectedKeys, setSelectedKeys] = React.useState<string[]>([]);
  const [isSaving, setIsSaving] = React.useState(false);

  // Lấy toàn bộ quyền hệ thống
  const { data: allPermissions, isLoading: isLoadingAll } = useQuery({
    queryKey: ['permissions'],
    queryFn: fetchPermissions,
    enabled: isOpen,
  });

  // Lấy quyền hiện tại của Role
  const { data: rolePermissions, isLoading: isLoadingRolePerms } = useQuery({
    queryKey: ['rolePermissions', role?.id],
    queryFn: () => getRolePermissions(role!.id),
    enabled: isOpen && !!role?.id,
  });

  React.useEffect(() => {
    if (isOpen && rolePermissions) {
      setSelectedKeys(rolePermissions);
    } else if (!isOpen) {
      setSelectedKeys([]);
    }
  }, [isOpen, rolePermissions]);

  const handleCheckboxChange = (key: string, checked: boolean) => {
    if (checked) {
      setSelectedKeys((prev) => [...prev, key]);
    } else {
      setSelectedKeys((prev) => prev.filter((k) => k !== key));
    }
  };

  const handleSelectGroup = (groupKeys: string[], selectAll: boolean) => {
    if (selectAll) {
      const newKeys = new Set([...selectedKeys, ...groupKeys]);
      setSelectedKeys(Array.from(newKeys));
    } else {
      const newKeys = selectedKeys.filter((k) => !groupKeys.includes(k));
      setSelectedKeys(newKeys);
    }
  };

  const handleSave = async () => {
    if (!role?.id) return;
    setIsSaving(true);
    try {
      await replaceRolePermissions(role.id, { permissionKeys: selectedKeys });
      queryClient.invalidateQueries({ queryKey: ['rolePermissions', role.id] });
      toast.success('Cập nhật phân quyền thành công');
      onSuccess();
      onClose();
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Có lỗi xảy ra khi lưu quyền'));
    } finally {
      setIsSaving(false);
    }
  };

  const grouped = React.useMemo(() => groupPermissions(allPermissions || []), [allPermissions]);
  const groupKeys = Object.keys(grouped);
  const isLoading = isLoadingAll || isLoadingRolePerms;

  return (
    <Drawer
      title={`Phân quyền: ${role?.name?.toUpperCase() || ''}`}
      placement="right"
      width={500}
      onClose={onClose}
      open={isOpen}
      destroyOnClose
      extra={
        <Space>
          <Button onClick={onClose}>Hủy</Button>
          <Button type="primary" onClick={handleSave} loading={isSaving} disabled={role?.isSystem && role?.name === 'admin'}>
            Lưu thay đổi
          </Button>
        </Space>
      }
    >
      <div style={{ marginBottom: 16 }}>
        <Typography.Text type="secondary">
          Tích chọn các quyền mà vai trò này được phép thực hiện. Vai trò hệ thống cốt lõi (Admin) sẽ không thể thay đổi quyền.
        </Typography.Text>
      </div>

      {isLoading ? (
        <div style={{ textAlign: 'center', padding: 40 }}>
          <Spin size="large" />
        </div>
      ) : (
        <Collapse defaultActiveKey={groupKeys} ghost>
          {groupKeys.map((group) => {
            const groupPermKeys = grouped[group].map((p) => p.key);
            const isAllSelected = groupPermKeys.every((k) => selectedKeys.includes(k));
            const isIndeterminate = !isAllSelected && groupPermKeys.some((k) => selectedKeys.includes(k));

            return (
              <Collapse.Panel
                key={group}
                header={
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', paddingRight: 16 }}>
                    <Typography.Text strong style={{ textTransform: 'uppercase', fontSize: 13, color: token.colorTextSecondary }}>
                      {group}
                    </Typography.Text>
                    <div onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={isAllSelected}
                        indeterminate={isIndeterminate}
                        onChange={(e) => handleSelectGroup(groupPermKeys, e.target.checked)}
                        disabled={role?.isSystem && role?.name === 'admin'}
                      >
                        Chọn tất cả
                      </Checkbox>
                    </div>
                  </div>
                }
                style={{ borderBottom: `1px solid ${token.colorBorderSecondary}` }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingLeft: 8 }}>
                  {grouped[group].map((perm) => (
                    <Checkbox
                      key={perm.key}
                      checked={selectedKeys.includes(perm.key)}
                      onChange={(e) => handleCheckboxChange(perm.key, e.target.checked)}
                      disabled={role?.isSystem && role?.name === 'admin'}
                    >
                      <span style={{ fontWeight: 500, display: 'inline-block', width: 80 }}>{perm.action.toUpperCase()}</span>
                      <Typography.Text type="secondary">{perm.description}</Typography.Text>
                    </Checkbox>
                  ))}
                </div>
              </Collapse.Panel>
            );
          })}
        </Collapse>
      )}
    </Drawer>
  );
};

export default PermissionDrawer;
