import { Space, Table, Tag, Tooltip, Typography, Empty } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  CheckOutlined,
  ClockCircleOutlined,
  EyeOutlined,
  RetweetOutlined,
  StopOutlined,
} from '@ant-design/icons';
import RowActionButton from '../../../components/common/RowActionButton';
import { getModuleLabel, getOperationLabel, getRequestStatusLabel } from '../constants';
import type { ApprovalRequestItem } from '../types';
import { buildTargetLabel, formatDateTime, getActionState, getStatusTagColor } from '../utils';

type ApprovalRequestTableProps = {
  items: ApprovalRequestItem[];
  isLoading: boolean;
  isApprovingAll: boolean;
  busyRequestId: string;
  onOpenDetail: (item: ApprovalRequestItem) => void;
  onApprove: (item: ApprovalRequestItem) => void;
  onReject: (item: ApprovalRequestItem) => void;
  onRetry: (item: ApprovalRequestItem) => void;
};

const ApprovalRequestTable = ({
  items,
  isLoading,
  isApprovingAll,
  busyRequestId,
  onOpenDetail,
  onApprove,
  onReject,
  onRetry,
}: ApprovalRequestTableProps) => {
  const columns: ColumnsType<ApprovalRequestItem> = [
    {
      title: 'Request',
      dataIndex: 'requestId',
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
      width: 130,
      render: getModuleLabel,
    },
    {
      title: 'Thao tác',
      dataIndex: 'operation',
      width: 120,
      render: getOperationLabel,
    },
    {
      title: 'Tóm tắt',
      width: 350,
      render: (_, item) => {
        const actionState = getActionState(item);
        const targetLabel = buildTargetLabel(item);
        const summaryText =
          item.summary || `${getOperationLabel(item.operation)} ${item.module || 'dữ liệu'}: ${targetLabel}`;
        const blockReason = item?.dependencyState?.reason || '';

        return (
          <Space direction="vertical" size={2}>
            <Typography.Text>{summaryText}</Typography.Text>
            <Typography.Text type="secondary">{targetLabel}</Typography.Text>
            {actionState.isBlocked && (
              <Tooltip title={blockReason}>
                <Typography.Text type="danger">Bị chặn: {blockReason}</Typography.Text>
              </Tooltip>
            )}
          </Space>
        );
      },
    },
    {
      title: 'Người tạo',
      width: 140,
      render: (_, item) => item.requestedBy?.displayName || item.requestedBy?.username || '--',
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 130,
      render: (value?: string) => (
        <Tag color={getStatusTagColor(value)}>{getRequestStatusLabel(value)}</Tag>
      ),
    },
    {
      title: 'Thời gian tạo',
      width: 210,
      render: (_, item) => {
        const rollbackStatus = item?.rollback?.status || '';
        const rollbackError = item?.rollback?.lastError || '';

        return (
          <Space direction="vertical" size={2}>
            <Typography.Text>{formatDateTime(item.createdAt)}</Typography.Text>
            {item.apply?.lastError && (
              <Typography.Text type="danger">Lỗi: {item.apply.lastError}</Typography.Text>
            )}
            {item.status === 'REJECTED' && rollbackStatus === 'SUCCESS' && (
              <Typography.Text type="success">Rollback test: Thành công</Typography.Text>
            )}
            {item.status === 'REJECTED' && rollbackStatus === 'FAILED' && (
              <Typography.Text type="danger">
                Rollback test lỗi: {rollbackError || 'Không xác định'}
              </Typography.Text>
            )}
          </Space>
        );
      },
    },
    {
      title: 'Người duyệt',
      width: 140,
      render: (_, item) =>
        item.review?.reviewedBy?.displayName ||
        item.review?.reviewedBy?.username ||
        '--',
    },
    {
      title: 'Thời gian duyệt',
      width: 180,
      render: (_, item) => formatDateTime(item?.review?.reviewedAt),
    },
    {
      title: 'Hành động',
      width: 170,
      align: 'center',
      render: (_, item) => {
        const actionState = getActionState(item);
        const isBusy = isApprovingAll || busyRequestId === item.requestId;

        return (
          <Space size={6}>
            <RowActionButton
              variant="detail"
              icon={<EyeOutlined />}
              title="Xem chi tiết"
              disabled={isBusy}
              onClick={() => onOpenDetail(item)}
            />
            {actionState.canApprove && (
              <RowActionButton
                variant="approve"
                icon={<CheckOutlined />}
                title="Duyệt"
                disabled={isBusy}
                onClick={() => onApprove(item)}
              />
            )}
            {actionState.canReject && (
              <RowActionButton
                variant="reject"
                icon={<StopOutlined />}
                title="Từ chối"
                disabled={isBusy}
                onClick={() => onReject(item)}
              />
            )}
            {actionState.canRetry && (
              <RowActionButton
                variant="retry"
                icon={<RetweetOutlined />}
                title="Thử lại"
                disabled={isBusy}
                onClick={() => onRetry(item)}
              />
            )}
            {!actionState.canApprove && !actionState.canReject && !actionState.canRetry && (
              <Typography.Text type="secondary">
                <ClockCircleOutlined />
              </Typography.Text>
            )}
          </Space>
        );
      },
    },
  ];

  return (
    <Table
      rowKey="requestId"
      loading={isLoading}
      columns={columns}
      dataSource={items}
      pagination={false}
      scroll={{ x: 1700 }}
      locale={{
        emptyText: (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="Không có request nào."
          />
        ),
      }}
    />
  );
};

export default ApprovalRequestTable;
