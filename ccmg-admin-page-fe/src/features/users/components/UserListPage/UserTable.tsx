import React from 'react';
import {
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  MailOutlined,
  PhoneOutlined,
} from '@ant-design/icons';
import { Avatar, Button, Space, Table, Tag, Tooltip, Typography, type TableColumnsType, Skeleton } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { getUserRoles } from '../../../../services/adminAccessApi';
import type { UserItem } from '../../types';

// Component con để fetch và hiển thị role cho từng dòng user mà không làm chậm payload chính.
const UserRolesCell = ({ userId }: { userId: string }) => {
  const { data: roles, isLoading } = useQuery({
    queryKey: ['userRoles', userId],
    queryFn: () => getUserRoles(userId),
    staleTime: 60000, // Cache 1 phút để tránh call API liên tục khi pagination
  });

  if (isLoading) return <Skeleton.Button active size="small" style={{ width: 80 }} />;
  if (!roles || roles.length === 0) return <Typography.Text type="secondary" style={{ fontSize: 12 }}>Chưa cấp quyền</Typography.Text>;

  return (
    <Space size={[0, 4]} wrap>
      {roles.map((role) => (
        <Tag key={role.id} color="blue" bordered={false} style={{ borderRadius: 4 }}>
          {role.name.toUpperCase()}
        </Tag>
      ))}
    </Space>
  );
};

type UserTableProps = {
  users: UserItem[];
  loading?: boolean;
  onEdit: (user: UserItem) => void;
  onDelete: (user: UserItem) => void;
  onView: (user: UserItem) => void;
  onViewPermissions: (user: UserItem) => void;
};

const getStatusLabel = (status?: string) => (status === 'inactive' ? 'Đã khóa' : 'Hoạt động');

const formatBirthDate = (value?: string | null) => {
  if (!value) return '---';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '---' : date.toLocaleDateString('vi-VN');
};

const UserTable = ({
  users,
  loading = false,
  onEdit,
  onDelete,
  onView,
  onViewPermissions,
}: UserTableProps) => {
  const columns = React.useMemo<TableColumnsType<UserItem>>(() => [
    {
      title: 'Thành viên',
      dataIndex: 'name',
      width: '28%',
      render: (_value, user) => (
        <Space>
          {/* Avatar ưu tiên màu từ backend, fallback dùng màu primary của AntD. */}
          <Avatar style={{ backgroundColor: user.avatarColor || '#1677ff', fontWeight: 700 }}>
            {(user.name || '?').charAt(0).toUpperCase()}
          </Avatar>
          <Space direction="vertical" size={0}>
            <Typography.Text strong ellipsis style={{ maxWidth: 220 }}>
              {user.name || 'Chưa cập nhật'}
            </Typography.Text>
            <Typography.Text type="secondary">ID: {String(user.id || '').slice(0, 8)}...</Typography.Text>
          </Space>
        </Space>
      ),
    },
    {
      title: 'Liên hệ',
      dataIndex: 'email',
      width: '24%',
      render: (_value, user) => (
        <Space direction="vertical" size={2}>
          <Typography.Text ellipsis style={{ maxWidth: 260 }} title={user.email || ''}>
            <MailOutlined /> {user.email || '---'}
          </Typography.Text>
          <Typography.Text type="secondary">
            <PhoneOutlined /> {user.phoneNumber || '---'}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: 'Giới tính',
      dataIndex: 'genderLabel',
      align: 'center',
      width: 120,
      render: (value) => value || 'Khác',
    },
    {
      title: 'Ngày sinh',
      dataIndex: 'bod',
      align: 'center',
      width: 120,
      render: formatBirthDate,
    },
    {
      title: 'Nhà cung cấp',
      dataIndex: 'provider',
      align: 'center',
      width: 130,
      render: (value) => String(value || 'email').toUpperCase(),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      align: 'center',
      width: 130,
      render: (status) => (
        <Tag color={status === 'inactive' ? 'default' : 'success'} bordered={false}>
          {getStatusLabel(status)}
        </Tag>
      ),
    },
    {
      title: 'Vai trò',
      key: 'roles',
      width: 180,
      render: (_value, user) => <UserRolesCell userId={user.id} />,
    },
    {
      title: 'Thao tác',
      key: 'actions',
      align: 'center',
      width: 160,
      render: (_value, user) => (
        <Space size={4}>
          <Tooltip title="Xem chi tiết quyền">
            <Button type="text" onClick={() => onViewPermissions(user)} style={{ color: '#1677ff', background: '#e6f4ff' }}>
              <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><path d="m9 12 2 2 4-4"></path></svg>
            </Button>
          </Tooltip>
          <Tooltip title="Chỉnh sửa">
            <Button type="text" icon={<EditOutlined />} onClick={() => onEdit(user)} />
          </Tooltip>
          <Tooltip title="Xóa">
            <Button danger type="text" icon={<DeleteOutlined />} onClick={() => onDelete(user)} />
          </Tooltip>
        </Space>
      ),
    },
  ], [onDelete, onEdit, onViewPermissions]);

  return (
    <Table<UserItem>
      rowKey="id"
      className="user-table-card"
      columns={columns}
      dataSource={users}
      loading={loading}
      pagination={false}
      scroll={{ x: 980 }}
    />
  );
};

export default UserTable;
