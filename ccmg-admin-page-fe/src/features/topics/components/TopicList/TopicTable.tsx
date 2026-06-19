import { Link } from 'react-router-dom';
import { Empty, Space, Table, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  BookOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  ReadOutlined,
} from '@ant-design/icons';

import RowActionButton, { RowActionLink } from '../../../../components/common/RowActionButton';
import type { Topic } from '../../types';
import './TopicTable.css';

type TopicTableProps = {
  topics: Topic[];
  isLoading: boolean;
  courseId: string;
  onView: (topic: Topic) => void;
  onEdit: (topic: Topic) => void;
  onDelete: (topicId: string) => void;
};

const TopicTable = ({
  topics,
  isLoading,
  courseId,
  onView,
  onEdit,
  onDelete,
}: TopicTableProps) => {
  const columns: ColumnsType<Topic> = [
    {
      title: 'Tên Chủ Đề',
      dataIndex: 'topicName',
      width: '35%',
      render: (_: string, topic) => (
        <Link
          to={`/topics/${topic.id}/lessons?courseId=${courseId}`}
          className="topic-name-link"
          title={topic.topicName}
        >
          <BookOutlined />
          <Typography.Text strong>{topic.topicName}</Typography.Text>
        </Link>
      ),
    },
    {
      title: 'Mô tả',
      dataIndex: 'description',
      render: (description?: string) => (
        <Typography.Paragraph
          ellipsis={{ rows: 2, tooltip: description || 'Không có mô tả' }}
          className="topic-description-text"
        >
          {description || 'Không có mô tả'}
        </Typography.Paragraph>
      ),
    },
    {
      title: 'Thao tác',
      align: 'center',
      width: 220,
      render: (_: unknown, topic) => (
        <Space size={6}>
          <RowActionButton
            variant="view"
            icon={<EyeOutlined />}
            title="Xem chi tiết"
            onClick={() => onView(topic)}
          />
          <RowActionLink
            to={`/topics/${topic.id}/lessons?courseId=${courseId}`}
            variant="view"
            icon={<ReadOutlined />}
            title="Xem bài học"
          />
          <RowActionButton
            variant="edit"
            icon={<EditOutlined />}
            title="Sửa"
            onClick={() => onEdit(topic)}
          />
          <RowActionButton
            variant="delete"
            icon={<DeleteOutlined />}
            title="Xóa"
            onClick={() => onDelete(topic.id)}
          />
        </Space>
      ),
    },
  ];

  return (
    <Table
      rowKey="id"
      columns={columns}
      dataSource={topics}
      loading={isLoading}
      pagination={false}
      scroll={{ x: 760 }}
      locale={{
        emptyText: (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="Chưa có chủ đề nào trong mục này"
          />
        ),
      }}
    />
  );
};

export default TopicTable;
