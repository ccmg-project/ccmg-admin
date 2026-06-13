import React from 'react';
import {
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  MailOutlined,
  PhoneOutlined,
} from '@ant-design/icons';
import { Avatar, Button, Space, Table, Tag, Tooltip, Typography, type TableColumnsType } from 'antd';
import type { UserItem } from '../../types';

type UserTableProps = {
  users: UserItem[];
  loading?: boolean;
  onEdit: (user: UserItem) => void;
  onDelete: (user: UserItem) => void;
  onView: (user: UserItem) => void;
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
        <Tag color={status === 'inactive' ? 'default' : 'success'}>
          {getStatusLabel(status)}
        </Tag>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      align: 'center',
      width: 140,
      render: (_value, user) => (
        <Space size={8}>
          {/* Button icon giữ thao tác rõ ràng và tận dụng style/disabled/focus của Ant Design. */}
          <Tooltip title="Xem chi tiết">
            <Button type="text" icon={<EyeOutlined />} onClick={() => onView(user)} />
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
  ], [onDelete, onEdit, onView]);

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
