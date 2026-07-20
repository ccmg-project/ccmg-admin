import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Button,
  Checkbox,
  Descriptions,
  Modal,
  Select,
  Space,
  Spin,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';

import {
  ACTION_MODE_OPTIONS,
  getModuleLabel,
  getOperationLabel,
  getRequestStatusLabel,
} from '../constants';
import type {
  ApprovalActionMode,
  ApprovalBatchActionPayload,
  ApprovalBatchDetail,
  ApprovalBatchRequestItem,
} from '../types';
import './ApprovalBatchDetailModal.css';

type ApprovalBatchDetailModalProps = {
  isOpen?: boolean;
  isLoading?: boolean;
  data?: ApprovalBatchDetail | null;
  busyAction?: string;
  onClose: () => void;
  onApproveAll: (payload: ApprovalBatchActionPayload) => void | Promise<void>;
  onRejectAll: (payload: ApprovalBatchActionPayload) => void | Promise<void>;
  onApproveSelected: (payload: ApprovalBatchActionPayload) => void | Promise<void>;
  onRejectSelected: (payload: ApprovalBatchActionPayload) => void | Promise<void>;
};

const EMPTY_REQUEST_LIST: ApprovalBatchRequestItem[] = [];
const TABLE_SCROLL_CONFIG = { x: 900, y: 260 } as const;

const normalizeRequestId = (value: unknown) => {
  if (value === null || value === undefined) return '';
  return String(value).trim();
};

const isActionableRequest = (item?: ApprovalBatchRequestItem) =>
  item?.status === 'PENDING' || item?.status === 'FAILED';

const isSameStringArray = (left: string[] = [], right: string[] = []) => {
  if (left.length !== right.length) return false;
  return left.every((item, index) => item === right[index]);
};

const formatDateTime = (value?: string | number | Date) => {
  if (!value) return '--';

  try {
    return new Date(value).toLocaleString('vi-VN');
  } catch {
    return '--';
  }
};

// Ưu tiên STT gốc từ file import để người duyệt đối chiếu đúng dòng dữ liệu.
const resolveBatchDisplayOrder = (item: ApprovalBatchRequestItem, index: number) => {
  const batchStt =
    item?.batchStt === null || item?.batchStt === undefined
      ? ''
      : String(item.batchStt).trim();
  if (batchStt) return batchStt;

  return item?.batchOrder || index + 1;
};

const ApprovalBatchDetailModal = ({
  isOpen = false,
  isLoading = false,
  data = null,
  busyAction = '',
  onClose,
  onApproveAll,
  onRejectAll,
  onApproveSelected,
  onRejectSelected,
}: ApprovalBatchDetailModalProps) => {
  const [mode, setMode] = useState<ApprovalActionMode>('best_effort');
  const [selectedRequestIds, setSelectedRequestIds] = useState<string[]>([]);
  const syncedSelectionKeyRef = useRef('');

  const requests = Array.isArray(data?.requests) ? data.requests : EMPTY_REQUEST_LIST;
  const isBusy = Boolean(busyAction);

  const actionableRequestIds = useMemo(
    () =>
      requests
        .filter(isActionableRequest)
        .map((item) => normalizeRequestId(item?.requestId))
        .filter(Boolean),
    [requests],
  );

  const actionableSelectionKey = useMemo(
    () => actionableRequestIds.join('|'),
    [actionableRequestIds],
  );

  useEffect(() => {
    if (!isOpen) return;

    // Đồng bộ selection khi mở modal hoặc khi dữ liệu batch thật sự thay đổi.
    const currentSelectionKey = `${data?.batchId || ''}:${actionableSelectionKey}`;
    if (syncedSelectionKeyRef.current === currentSelectionKey) return;
    syncedSelectionKeyRef.current = currentSelectionKey;

    setMode('best_effort');
    setSelectedRequestIds((previousState) =>
      isSameStringArray(previousState, actionableRequestIds)
        ? previousState
        : actionableRequestIds,
    );
  }, [actionableRequestIds, actionableSelectionKey, data?.batchId, isOpen]);

  useEffect(() => {
    if (isOpen) return;

    // Reset khóa đồng bộ để lần mở sau luôn nhận dữ liệu batch mới nhất.
    syncedSelectionKeyRef.current = '';
  }, [isOpen]);

  const selectedCount = selectedRequestIds.length;
  const actionableCount = actionableRequestIds.length;
  const allSelected =
    actionableCount > 0 &&
    selectedCount === actionableCount &&
    actionableRequestIds.every((item) => selectedRequestIds.includes(item));

  const toggleSelectAll = () => {
    setSelectedRequestIds(allSelected ? [] : actionableRequestIds);
  };

  const toggleRequest = (requestId?: string) => {
    const normalizedRequestId = normalizeRequestId(requestId);
    if (!normalizedRequestId) return;

    setSelectedRequestIds((previousState) =>
      previousState.includes(normalizedRequestId)
        ? previousState.filter((item) => item !== normalizedRequestId)
        : [...previousState, normalizedRequestId],
    );
  };

  const buildActionPayload = (): ApprovalBatchActionPayload => ({ mode });
  const buildSelectedPayload = (): ApprovalBatchActionPayload => ({
    mode,
    requestIds: selectedRequestIds,
  });

  const columns: ColumnsType<ApprovalBatchRequestItem> = [
    {
      title: (
        <Checkbox
          checked={allSelected}
          disabled={isBusy || actionableCount === 0}
          onChange={toggleSelectAll}
        />
      ),
      width: 72,
      align: 'center',
      render: (_, item) => {
        const normalizedRequestId = normalizeRequestId(item?.requestId);
        const actionable = isActionableRequest(item);

        return (
          <Checkbox
            checked={selectedRequestIds.includes(normalizedRequestId)}
            disabled={!actionable || isBusy || !normalizedRequestId}
            onChange={() => toggleRequest(item?.requestId)}
          />
        );
      },
    },
    {
      title: '#',
      width: 80,
      render: (_, item, index) => resolveBatchDisplayOrder(item, index),
    },
    {
      title: 'Request',
      dataIndex: 'requestId',
      render: (value?: string) => (
        <Typography.Text code>{normalizeRequestId(value) || '--'}</Typography.Text>
      ),
    },
    {
      title: 'Thao tác',
      dataIndex: 'operation',
      width: 130,
      render: (value?: string) => getOperationLabel(value),
    },
    {
      title: 'Tóm tắt',
      dataIndex: 'summary',
      render: (value?: string) => value || '--',
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 140,
      render: (value?: string) => (
        <Tag color={value === 'FAILED' ? 'error' : value === 'PENDING' ? 'processing' : 'default'}>
          {getRequestStatusLabel(value)}
        </Tag>
      ),
    },
  ];

  return (
    <Modal
      destroyOnClose
      open={isOpen}
      title="Chi tiết lô duyệt import"
      onCancel={onClose}
      footer={null}
      width={1040}
      style={{ top: 32 }}
      className="approval-batch-detail-modal"
    >
      <Spin spinning={isLoading}>
        <Space direction="vertical" size={18} className="approval-batch-detail-content">
          <Typography.Text type="secondary">{data?.batchId || '--'}</Typography.Text>

          <Descriptions bordered size="small" column={{ xs: 1, md: 2 }}>
            <Descriptions.Item label="File">{data?.fileName || '--'}</Descriptions.Item>
            <Descriptions.Item label="Sheet">{data?.sheetName || '--'}</Descriptions.Item>
            <Descriptions.Item label="Module">
              {getModuleLabel(data?.module)}
            </Descriptions.Item>
            <Descriptions.Item label="Danh mục">
              {data?.category || '--'}
            </Descriptions.Item>
            <Descriptions.Item label="Người import">
              {data?.createdBy?.displayName || data?.createdBy?.username || '--'}
            </Descriptions.Item>
            <Descriptions.Item label="Tạo lúc">
              {formatDateTime(data?.createdAt)}
            </Descriptions.Item>
          </Descriptions>

          <Space wrap size={8}>
            <Tag>Tổng: {data?.summary?.total || 0}</Tag>
            <Tag color="blue">Create: {data?.summary?.createCount || 0}</Tag>
            <Tag color="cyan">Update: {data?.summary?.updateCount || 0}</Tag>
            <Tag color="processing">Pending: {data?.summary?.pendingCount || 0}</Tag>
            <Tag color="success">Applied: {data?.summary?.appliedCount || 0}</Tag>
            <Tag color="default">Rejected: {data?.summary?.rejectedCount || 0}</Tag>
            <Tag color="error">Failed: {data?.summary?.failedCount || 0}</Tag>
            <Tag color="warning">Bỏ qua: {data?.summary?.skippedCount || 0}</Tag>
          </Space>

          <Space wrap className="approval-batch-action-row">
            <Select
              value={mode}
              options={[...ACTION_MODE_OPTIONS]}
              disabled={isBusy}
              onChange={(value) => setMode(value)}
              className="approval-batch-mode-select"
            />
            <Button
              type="primary"
              loading={busyAction === 'approve-all'}
              disabled={isBusy || actionableCount === 0}
              onClick={() => onApproveAll(buildActionPayload())}
            >
              Duyệt toàn bộ
            </Button>
            <Button
              danger
              loading={busyAction === 'reject-all'}
              disabled={isBusy || actionableCount === 0}
              onClick={() => onRejectAll(buildActionPayload())}
            >
              Từ chối toàn bộ
            </Button>
            <Button
              loading={busyAction === 'approve-selected'}
              disabled={isBusy || selectedCount === 0}
              onClick={() => onApproveSelected(buildSelectedPayload())}
            >
              Duyệt đã chọn ({selectedCount})
            </Button>
            <Button
              danger
              loading={busyAction === 'reject-selected'}
              disabled={isBusy || selectedCount === 0}
              onClick={() => onRejectSelected(buildSelectedPayload())}
            >
              Từ chối đã chọn ({selectedCount})
            </Button>
          </Space>

          <Table
            rowKey={(item, index) => normalizeRequestId(item?.requestId) || `${index}`}
            columns={columns}
            dataSource={requests}
            pagination={false}
            scroll={TABLE_SCROLL_CONFIG}
            className="approval-batch-detail-table"
          />
        </Space>
      </Spin>
    </Modal>
  );
};

export default ApprovalBatchDetailModal;
