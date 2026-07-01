import React from 'react';
import { BookOutlined, DeleteOutlined, EditOutlined, EyeOutlined } from '@ant-design/icons';
import { Button, Empty, Space, Switch, Table, Tooltip, Typography, type TableColumnsType } from 'antd';
import type { DictionaryItem } from '../../types';

const { Text, Paragraph } = Typography;

type DictionaryTableProps = {
  dictionaries: DictionaryItem[];
  isLoading: boolean;
  onView: (item: DictionaryItem) => void;
  onEdit: (item: DictionaryItem) => void;
  onDelete: (itemId: string) => void;
  onToggleAutoAnnotate: (item: DictionaryItem) => void;
  togglingId?: string;
};

const formatDateTime = (value?: string) => {
  if (!value) return '--';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '--';

  return date.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

const DictionaryTable = ({
  dictionaries,
  isLoading,
  onView,
  onEdit,
  onDelete,
  onToggleAutoAnnotate,
  togglingId = '',
}: DictionaryTableProps) => {
  const columns = React.useMemo<TableColumnsType<DictionaryItem>>(() => [
    {
      title: 'Thuật ngữ',
      key: 'term',
      width: '25%',
      render: (_, item) => {
        // Ưu tiên hiển thị tiếng Việt, nếu không có thì lấy ngôn ngữ đầu tiên tìm được
        const term = item.translations?.['vi']?.term || Object.values(item.translations || {})[0]?.term || '--';
        return (
          <Tooltip title={term}>
            <Space>
              <BookOutlined style={{ color: '#1890ff' }} />
              <Text strong style={{ color: '#1890ff', cursor: 'pointer' }}>
                {term}
              </Text>
            </Space>
          </Tooltip>
        );
      },
    },
    {
      title: 'Định nghĩa',
      key: 'definition',
      render: (_, item) => {
        // Ưu tiên hiển thị định nghĩa tiếng Việt
        const definition = item.translations?.['vi']?.definition || Object.values(item.translations || {})[0]?.definition || '--';
        return (
          <Paragraph
            title={definition}
            ellipsis={{ rows: 2, expandable: false }}
            style={{ marginBottom: 0, color: '#595959' }}
          >
            {definition}
          </Paragraph>
        );
      },
    },
    {
      title: 'Tự động chú thích',
      dataIndex: 'autoAnnotateEnabled',
      align: 'center',
      width: 170,
      render: (_, item) => (
        <Switch
          checked={Boolean(item.autoAnnotateEnabled)}
          loading={togglingId === item.id}
          disabled={Boolean(togglingId && togglingId !== item.id)}
          onChange={() => onToggleAutoAnnotate(item)}
        />
      ),
    },
    {
      title: 'Cập nhật',
      dataIndex: 'updatedAt',
      align: 'center',
      width: 180,
      render: (_, item) => (
        <Text type="secondary">
          {formatDateTime(item.updatedAt || item.createdAt)}
        </Text>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      align: 'center',
      width: 160,
      render: (_, item) => (
        <Space size={8}>
          <Tooltip title="Xem chi tiết">
            <Button type="text" icon={<EyeOutlined />} onClick={() => onView(item)} />
          </Tooltip>
          <Tooltip title="Chỉnh sửa">
            <Button type="text" icon={<EditOutlined />} onClick={() => onEdit(item)} />
          </Tooltip>
          <Tooltip title="Xóa">
            <Button danger type="text" icon={<DeleteOutlined />} onClick={() => onDelete(item.id)} />
          </Tooltip>
        </Space>
      ),
    },
  ], [onDelete, onEdit, onToggleAutoAnnotate, onView, togglingId]);

  return (
    <Table<DictionaryItem>
      rowKey="id"
      columns={columns}
      dataSource={dictionaries}
      loading={isLoading}
      pagination={false}
      locale={{ emptyText: <Empty description="Chưa có mục từ nào phù hợp" /> }}
      scroll={{ x: 920 }}
      rowClassName={() => 'dictionary-table-row'}
    />
  );
};

export default DictionaryTable;
