import type { ReactNode } from 'react';
import { Button, Empty, Space, Switch, Table, Tag, Tooltip, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, EditOutlined, EyeOutlined, HolderOutlined, PlusOutlined } from '@ant-design/icons';
import { ANNOUNCEMENT_TYPE_META } from '../constants';
import type { Announcement } from '../types';
import RowActionButton from '../../../components/common/RowActionButton';
import { formatDate, isAnnouncementVisible } from '../utils';

type DraggableBodyRowProps = React.HTMLAttributes<HTMLTableRowElement> & {
  moveRow?: (dragIndex: number, hoverIndex: number) => void;
  onDragEnd?: () => void;
};

type AnnouncementTableProps = {
  items: Announcement[];
  isLoading: boolean;
  isReorderEnabled: boolean;
  currentPage: number;
  itemsPerPage: number;
  rowKey: (item: Announcement) => string;
  onView: (item: Announcement) => void;
  onEdit: (item: Announcement) => void;
  onDelete: (item: Announcement) => void;
  onToggleStatus: (item: Announcement) => void;
  onMoveRowByButton: (realIndex: number, direction: -1 | 1) => void;
  onAddAnnouncement: () => void;
  draggableRowComponent: React.ComponentType<DraggableBodyRowProps>;
};

const AnnouncementTable = ({
  items,
  isLoading,
  isReorderEnabled,
  currentPage,
  itemsPerPage,
  rowKey,
  onView,
  onEdit,
  onDelete,
  onToggleStatus,
  onMoveRowByButton,
  onAddAnnouncement,
  draggableRowComponent: DraggableBodyRow,
}: AnnouncementTableProps) => {
  const columns: ColumnsType<Announcement> = [
    {
      title: '',
      width: 52,
      render: () =>
        isReorderEnabled ? (
          <Tooltip title="Kéo để đổi thứ tự">
            <HolderOutlined className="announcement-drag-handle" />
          </Tooltip>
        ) : null,
    },
    {
      title: 'Thông tin',
      dataIndex: 'title',
      render: (_: string, item) => (
        <Space direction="vertical" size={2}>
          <Typography.Text strong>{item.title}</Typography.Text>
          <Typography.Link href={item.targetUrl} target="_blank" rel="noreferrer">
            {item.targetUrl}
          </Typography.Link>
        </Space>
      ),
    },
    {
      title: 'Loại tin',
      dataIndex: 'type',
      align: 'center',
      width: 140,
      render: (type: Announcement['type']) => {
        const meta = ANNOUNCEMENT_TYPE_META[type] || ANNOUNCEMENT_TYPE_META.news;
        const Icon = meta.icon;

        return (
          <Tag color={meta.color} icon={<Icon />}>
            {meta.label}
          </Tag>
        );
      },
    },
    {
      title: 'Thời gian hiệu lực',
      width: 230,
      render: (_: unknown, item) => (
        <Space direction="vertical" size={2}>
          <Typography.Text>Từ: {formatDate(item.startDate)}</Typography.Text>
          <Typography.Text type="secondary">Đến: {formatDate(item.endDate)}</Typography.Text>
        </Space>
      ),
    },
    {
      title: 'Ưu tiên',
      dataIndex: 'order',
      align: 'center',
      width: 100,
      render: (order?: number) => <Tag color="blue">#{Number(order || 0)}</Tag>,
    },
    {
      title: 'Trạng thái',
      align: 'center',
      width: 160,
      render: (_: unknown, item) => {
        const visible = isAnnouncementVisible(item);

        return (
          <Space direction="vertical" size={4} align="center">
            <Tag color={visible ? 'success' : 'default'}>
              {visible ? 'Đang hiển thị' : 'Đang ẩn'}
            </Tag>
            <Switch
              size="small"
              checked={visible}
              onChange={() => onToggleStatus(item)}
            />
          </Space>
        );
      },
    },
    {
      title: 'Thao tác',
      align: 'center',
      width: 180,
      render: (_: unknown, item, index) => {
        const realIndex = (currentPage - 1) * itemsPerPage + index;
        const actions: ReactNode[] = [
          <RowActionButton
            key="view"
            variant="view"
            icon={<EyeOutlined />}
            title="Xem chi tiết"
            onClick={() => onView(item)}
          />,
          <RowActionButton
            key="edit"
            variant="edit"
            icon={<EditOutlined />}
            title="Chỉnh sửa"
            onClick={() => onEdit(item)}
          />,
          <RowActionButton
            key="delete"
            variant="delete"
            icon={<DeleteOutlined />}
            title="Xóa"
            onClick={() => onDelete(item)}
          />,
        ];

        if (isReorderEnabled) {
          actions.unshift(
            <RowActionButton
              key="up"
              variant="move"
              icon={<ArrowUpOutlined />}
              title="Lên trên"
              disabled={realIndex === 0}
              onClick={() => onMoveRowByButton(realIndex, -1)}
            />,
            <RowActionButton
              key="down"
              variant="move"
              icon={<ArrowDownOutlined />}
              title="Xuống dưới"
              disabled={realIndex === items.length - 1}
              onClick={() => onMoveRowByButton(realIndex, 1)}
            />,
          );
        }

        return <Space size={6}>{actions}</Space>;
      },
    },
  ];

  return (
    <Table
      rowKey={rowKey}
      loading={isLoading}
      columns={columns}
      dataSource={items}
      pagination={false}
      locale={{
        emptyText: (
          <Empty
            description="Chưa có thông báo nào"
            image={Empty.PRESENTED_IMAGE_SIMPLE}
          >
            <Button type="primary" icon={<PlusOutlined />} onClick={onAddAnnouncement}>
              Tạo thông báo mới
            </Button>
          </Empty>
        ),
      }}
      components={{
        body: {
          row: DraggableBodyRow,
        },
      }}
      onRow={(_: Announcement, index?: number) => ({
        'data-row-index': (currentPage - 1) * itemsPerPage + Number(index || 0),
      }) as React.HTMLAttributes<HTMLTableRowElement>}
      scroll={{ x: 1100 }}
    />
  );
};

export default AnnouncementTable;
