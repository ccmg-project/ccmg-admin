import React from 'react';
import { DeleteOutlined, EditOutlined, SettingOutlined } from '@ant-design/icons';
import { Button, Space, Table, Tag, Tooltip, Typography, type TableColumnsType } from 'antd';
import type { RoleItem } from '../types';

type RoleTableProps = {
  roles: RoleItem[];
  loading?: boolean;
  onEdit: (role: RoleItem) => void;
  onDelete: (role: RoleItem) => void;
  onViewPermissions: (role: RoleItem) => void;
};

const formatDate = (value?: string | null) => {
  if (!value) return '---';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '---' : date.toLocaleDateString('vi-VN');
};

const RoleTable = ({
  roles,
  loading = false,
  onEdit,
  onDelete,
  onViewPermissions,
}: RoleTableProps) => {
  const columns = React.useMemo<TableColumnsType<RoleItem>>(() => [
    {
      title: 'Tên vai trò',
      dataIndex: 'name',
      width: '25%',
      render: (name, role) => (
        <Space direction="vertical" size={0}>
          <Space>
            <Typography.Text strong style={{ textTransform: 'uppercase' }}>
              {name}
            </Typography.Text>
            {role.isSystem && <Tag color="red" bordered={false}>SYSTEM</Tag>}
          </Space>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            ID: {role.id.slice(0, 8)}...
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: 'Mô tả',
      dataIndex: 'description',
      width: '40%',
      render: (desc) => <Typography.Text type="secondary">{desc || '---'}</Typography.Text>,
    },
    {
      title: 'Số quyền hạn',
      dataIndex: 'permissionCount',
      align: 'center',
      width: 150,
      render: (count) => (
        <Tag color="blue" bordered={false}>
          {count || 0} quyền
        </Tag>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      align: 'center',
      width: 160,
      render: (_value, role) => (
        <Space size={4}>
          <Tooltip title="Thiết lập quyền">
            <Button type="text" onClick={() => onViewPermissions(role)} style={{ color: '#1677ff', background: '#e6f4ff' }}>
              <SettingOutlined />
            </Button>
          </Tooltip>
          <Tooltip title={role.isSystem ? 'Không thể sửa Vai trò hệ thống' : 'Chỉnh sửa'}>
            <Button type="text" icon={<EditOutlined />} onClick={() => onEdit(role)} disabled={role.isSystem} />
          </Tooltip>
          <Tooltip title={role.isSystem ? 'Không thể xóa Vai trò hệ thống' : 'Xóa'}>
            <Button danger type="text" icon={<DeleteOutlined />} onClick={() => onDelete(role)} disabled={role.isSystem} />
          </Tooltip>
        </Space>
      ),
    },
  ], [onDelete, onEdit, onViewPermissions]);

  return (
    <Table<RoleItem>
      rowKey="id"
      columns={columns}
      dataSource={roles}
      loading={loading}
      pagination={false}
      scroll={{ x: 800 }}
    />
  );
};

export default RoleTable;
