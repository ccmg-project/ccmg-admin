import { Empty, Space, Table, Tag, Tooltip, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { EyeOutlined } from '@ant-design/icons';
import RowActionButton from '../../../components/common/RowActionButton';
import { getBatchStatusLabel, getModuleLabel } from '../constants';
import type { ApprovalBatchItem } from '../types';
import { formatDateTime, getStatusTagColor } from '../utils';

type ApprovalBatchTableProps = {
  items: ApprovalBatchItem[];
  isLoading: boolean;
  onOpenDetail: (item: ApprovalBatchItem) => void;
};

const ApprovalBatchTable = ({ items, isLoading, onOpenDetail }: ApprovalBatchTableProps) => {
  const columns: ColumnsType<ApprovalBatchItem> = [
    {
      title: 'Batch',
      dataIndex: 'batchId',
      width: 120,
      render: (value?: string) => (
        <Tooltip title={value}>
          <Typography.Text code>{value ? `${value.split('-')[0]}...` : '--'}</Typography.Text>
        </Tooltip>
      ),
    },
    {
      title: 'Module',
      dataIndex: 'module',
      width: 150,
      render: (value?: string) => getModuleLabel(value),
    },
    {
      title: 'File import',
      width: 250,
      render: (_, item) => (
        <Space direction="vertical" size={2}>
          <Typography.Text ellipsis style={{ maxWidth: 220 }} title={item.fileName}>
            {item.fileName || '--'}
          </Typography.Text>
          <Typography.Text type="secondary">Sheet: {item.sheetName || '--'}</Typography.Text>
        </Space>
      ),
    },
    {
      title: 'Tóm tắt lô',
      width: 350,
      render: (_, item) => (
        <Space direction="vertical" size={2}>
          <Typography.Text>
            Tổng: <strong>{item.summary?.total || 0}</strong> | Create:{' '}
            <strong>{item.summary?.createCount || 0}</strong> | Update:{' '}
            <strong>{item.summary?.updateCount || 0}</strong>
          </Typography.Text>
          <Typography.Text type="secondary">
            Pending: <strong>{item.summary?.pendingCount || 0}</strong> | Applied:{' '}
            <strong>{item.summary?.appliedCount || 0}</strong> | Rejected:{' '}
            <strong>{item.summary?.rejectedCount || 0}</strong> | Failed:{' '}
            <strong>{item.summary?.failedCount || 0}</strong>
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: 'Người tạo',
      width: 140,
      render: (_, item) => item.createdBy?.displayName || item.createdBy?.username || '--',
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 160,
      render: (value?: string) => (
        <Tag color={getStatusTagColor(value)}>{getBatchStatusLabel(value)}</Tag>
      ),
    },
    {
      title: 'Thời gian',
      dataIndex: 'createdAt',
      width: 180,
      render: formatDateTime,
    },
    {
      title: 'Hành động',
      width: 110,
      align: 'center',
      render: (_, item) => (
        <RowActionButton
          variant="detail"
          icon={<EyeOutlined />}
          title="Xem chi tiết lô"
          onClick={() => onOpenDetail(item)}
        />
      ),
    },
  ];

  return (
    <Table
      rowKey="batchId"
      loading={isLoading}
      columns={columns}
      dataSource={items}
      pagination={false}
      scroll={{ x: 1400 }}
      locale={{
        emptyText: (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="Không có lô duyệt nào."
          />
        ),
      }}
    />
  );
};

export default ApprovalBatchTable;
