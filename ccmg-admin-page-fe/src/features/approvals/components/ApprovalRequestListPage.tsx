import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Button,
  Card,
  Empty,
  Input,
  Segmented,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
  Flex,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  CheckOutlined,
  ClockCircleOutlined,
  EyeOutlined,
  ReloadOutlined,
  RetweetOutlined,
  StopOutlined,
} from '@ant-design/icons';
import { toast } from 'react-toastify';

import ConfirmationModal from '../../../components/common/ConfirmationModal';
import PageHeader from '../../../components/common/PageHeader';
import Pagination from '../../../components/common/Pagination';
import RowActionButton from '../../../components/common/RowActionButton';
import ApprovalRequestDetailModal from './ApprovalRequestDetailModal';
import ApprovalBatchDetailModal from './ApprovalBatchDetailModal';
import useDebounce from '../../../hooks/useDebounce';
import { QUERY_KEYS } from '../../../constants/queryKeys';
import {
  approveAllApprovalBatchRequests,
  approveAllApprovalRequests,
  approveApprovalRequest,
  approveSelectedApprovalBatchRequests,
  getApprovalBatchById,
  getApprovalRequestById,
  listApprovalBatches,
  listApprovalRequests,
  rejectAllApprovalBatchRequests,
  rejectApprovalRequest,
  rejectSelectedApprovalBatchRequests,
  retryApprovalRequest,
} from '../../../services/approvalApi';
import {
  APPROVAL_VIEW_OPTIONS,
  BATCH_STATUS_OPTIONS,
  MODULE_OPTIONS,
  REQUEST_STATUS_OPTIONS,
  getBatchStatusLabel,
  getModuleLabel,
  getOperationLabel,
  getRequestStatusLabel,
} from '../constants';
import type {
  ApprovalActionState,
  ApprovalBatchActionPayload,
  ApprovalBatchDetail,
  ApprovalBatchItem,
  ApprovalBatchStatus,
  ApprovalPaginatedData,
  ApprovalRequestItem,
  ApprovalRequestStatus,
  ApprovalViewMode,
} from '../types';
import './ApprovalRequestListPage.css';

type ConfirmType = '' | 'approve' | 'reject' | 'retry' | 'approve-all';

type ConfirmState = {
  isOpen: boolean;
  type: ConfirmType;
  item: ApprovalRequestItem | null;
};

type DetailState = {
  isOpen: boolean;
  isLoading: boolean;
  item: ApprovalRequestItem | null;
  data: ApprovalRequestItem | null;
};

type BatchDetailState = {
  isOpen: boolean;
  isLoading: boolean;
  batchId: string;
  data: ApprovalBatchDetail | null;
  busyAction: string;
};

const LIMIT = 10;

const getErrorMessage = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message || fallback : fallback;

const formatDateTime = (value?: string | number | Date) => {
  if (!value) return '--';

  try {
    return new Date(value).toLocaleString('vi-VN');
  } catch {
    return '--';
  }
};

const showApprovalActionToast = (
  response: any,
  fallbackMessage: string,
) => {
  const message = response?.message || fallbackMessage;

  if (response?.severity === 'error') {
    toast.error(message);
    return;
  }
  if (response?.severity === 'warning') {
    toast.warn(message);
    return;
  }

  toast.success(message);
};

const getApprovalResponseData = (response: any) => response?.data || response;

const showSingleApprovalActionToast = (
  response: any,
  successMessage: string,
  failedMessage: string,
) => {
  const data = getApprovalResponseData(response);

  if (data?.status === 'FAILED') {
    toast.error(data?.apply?.lastError || failedMessage);
    return;
  }
  if (data?.status === 'APPLIED' || data?.status === 'REJECTED') {
    toast.success(response?.message || successMessage);
    return;
  }

  toast.warn(response?.message || failedMessage);
};

const buildTargetLabel = (item?: ApprovalRequestItem) => {
  if (item?.targetLabel) return item.targetLabel;
  if (['question', 'exam', 'topic', 'lesson'].includes(item?.module || '')) {
    return `${item?.category || '--'} / ${item?.targetId || 'CREATE'}`;
  }
  if (['banner', 'video_ad'].includes(item?.module || '')) {
    return item?.targetId || 'CREATE';
  }
  return item?.targetId || 'CREATE';
};

const getActionState = (item: ApprovalRequestItem): ApprovalActionState => {
  const dependencyState = item?.dependencyState || {};
  const isBlocked = Boolean(dependencyState.isBlocked);

  // Request còn phụ thuộc dữ liệu khác thì chỉ cho từ chối, không cho approve/retry.
  if (item?.status === 'PENDING') {
    return { canApprove: !isBlocked, canReject: true, canRetry: false, isBlocked };
  }
  if (item?.status === 'APPROVED') {
    return { canApprove: false, canReject: false, canRetry: !isBlocked, isBlocked };
  }
  if (item?.status === 'FAILED') {
    return { canApprove: false, canReject: true, canRetry: !isBlocked, isBlocked };
  }

  return { canApprove: false, canReject: false, canRetry: false, isBlocked: false };
};

const getStatusTagColor = (status?: string) => {
  if (status === 'PENDING' || status === 'PENDING_ALL' || status === 'PENDING_PARTIAL') return 'processing';
  if (status === 'APPLIED' || status === 'APPLIED_ALL') return 'success';
  if (status === 'FAILED') return 'error';
  if (status === 'REJECTED' || status === 'REJECTED_ALL') return 'default';
  if (status === 'APPROVED' || status === 'PARTIAL_DONE') return 'warning';
  return 'default';
};

const ApprovalRequestListPage = () => {
  const queryClient = useQueryClient();
  const [viewMode, setViewMode] = useState<ApprovalViewMode>('batch');
  const [requestStatus, setRequestStatus] = useState<ApprovalRequestStatus>('PENDING');
  const [batchStatus, setBatchStatus] = useState<ApprovalBatchStatus>('');
  const [moduleName, setModuleName] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);
  const [busyRequestId, setBusyRequestId] = useState('');
  const [isApprovingAll, setIsApprovingAll] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState>({
    isOpen: false,
    type: '',
    item: null,
  });
  const [detailState, setDetailState] = useState<DetailState>({
    isOpen: false,
    isLoading: false,
    item: null,
    data: null,
  });
  const [batchDetailState, setBatchDetailState] = useState<BatchDetailState>({
    isOpen: false,
    isLoading: false,
    batchId: '',
    data: null,
    busyAction: '',
  });

  const debouncedSearch = useDebounce(searchInput, 300);

  useEffect(() => {
    setPage(1);
  }, [batchStatus, debouncedSearch, moduleName, requestStatus, viewMode]);

  const requestQuery = useQuery({
    queryKey: [
      QUERY_KEYS.APPROVAL_REQUESTS,
      requestStatus,
      moduleName,
      debouncedSearch,
      page,
      LIMIT,
    ],
    queryFn: () =>
      listApprovalRequests({
        status: requestStatus || undefined,
        module: moduleName || undefined,
        search: debouncedSearch || undefined,
        page,
        limit: LIMIT,
      }),
    enabled: viewMode === 'request',
  });

  const batchQuery = useQuery({
    queryKey: [
      QUERY_KEYS.APPROVAL_BATCHES,
      batchStatus,
      moduleName,
      debouncedSearch,
      page,
      LIMIT,
    ],
    queryFn: () =>
      listApprovalBatches({
        status: batchStatus || undefined,
        module: moduleName || undefined,
        search: debouncedSearch || undefined,
        page,
        limit: LIMIT,
      }),
    enabled: viewMode === 'batch',
  });

  const activeQuery = viewMode === 'batch' ? batchQuery : requestQuery;
  const items = (activeQuery.data?.items || []) as Array<
    ApprovalBatchItem | ApprovalRequestItem
  >;
  const total = Number(activeQuery.data?.total || 0);

  const currentRequestQueryKey = useMemo(
    () => [
      QUERY_KEYS.APPROVAL_REQUESTS,
      requestStatus,
      moduleName,
      debouncedSearch,
      page,
      LIMIT,
    ],
    [debouncedSearch, moduleName, page, requestStatus],
  );

  // Đồng bộ lại cả tab request và batch vì một thao tác duyệt có thể đổi tổng hợp của lô.
  const refetchApprovalLists = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.APPROVAL_REQUESTS] }),
      queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.APPROVAL_BATCHES] }),
    ]);

    await Promise.all([
      queryClient.refetchQueries({ queryKey: [QUERY_KEYS.APPROVAL_REQUESTS], type: 'active' }),
      queryClient.refetchQueries({ queryKey: [QUERY_KEYS.APPROVAL_BATCHES], type: 'active' }),
    ]);
  };

  const removeRequestRowsFromCurrentCache = (requestIds: string[] = []) => {
    const removableIds = new Set(
      requestIds.map((requestId) => String(requestId || '').trim()).filter(Boolean),
    );
    if (removableIds.size === 0) return;

    queryClient.setQueryData<ApprovalPaginatedData<ApprovalRequestItem>>(
      currentRequestQueryKey,
      (previousData) => {
        if (!previousData || !Array.isArray(previousData.items)) return previousData;

        const nextItems = previousData.items.filter(
          (item) => !removableIds.has(String(item?.requestId || '')),
        );
        const removedCount = previousData.items.length - nextItems.length;
        if (removedCount <= 0) return previousData;

        return {
          ...previousData,
          items: nextItems,
          total: Math.max(Number(previousData.total || 0) - removedCount, 0),
        };
      },
    );
  };

  const extractCompletedRequestIds = (response: any) => {
    const resultItems = Array.isArray(response?.data?.results) ? response.data.results : [];
    return resultItems
      .filter(
        (result: any) =>
          result?.status === 'success' ||
          ['APPLIED', 'REJECTED'].includes(String(result?.nextStatus || '').trim()),
      )
      .map((result: any) => result.requestId)
      .filter(Boolean);
  };

  useEffect(() => {
    const parsedTotalPages = Number.parseInt(activeQuery.data?.totalPages, 10);
    const fallbackTotalPages = Math.ceil(total / LIMIT);
    const totalPages =
      Number.isInteger(parsedTotalPages) && parsedTotalPages > 0
        ? parsedTotalPages
        : fallbackTotalPages > 0
          ? fallbackTotalPages
          : null;

    // Chỉ kéo về trang cuối hợp lệ khi backend đã trả tổng trang rõ ràng.
    if (totalPages && page > totalPages) {
      setPage(totalPages);
    }
  }, [activeQuery.data?.totalPages, page, total]);

  const closeConfirm = () => {
    setConfirmState({ isOpen: false, type: '', item: null });
  };

  const closeDetail = () => {
    setDetailState({
      isOpen: false,
      isLoading: false,
      item: null,
      data: null,
    });
  };

  const closeBatchDetail = () => {
    setBatchDetailState({
      isOpen: false,
      isLoading: false,
      batchId: '',
      data: null,
      busyAction: '',
    });
  };

  const openDetail = async (item: ApprovalRequestItem) => {
    if (!item?.requestId) return;

    setDetailState({
      isOpen: true,
      isLoading: true,
      item,
      data: null,
    });

    try {
      const detailData = await getApprovalRequestById(item.requestId);
      setDetailState((previousState) => ({
        ...previousState,
        isLoading: false,
        data: detailData,
      }));
    } catch (error) {
      toast.error(getErrorMessage(error, 'Không thể tải chi tiết request.'));
      setDetailState((previousState) => ({ ...previousState, isLoading: false }));
    }
  };

  const openBatchDetail = async (item: ApprovalBatchItem) => {
    if (!item?.batchId) return;

    setBatchDetailState({
      isOpen: true,
      isLoading: true,
      batchId: item.batchId,
      data: null,
      busyAction: '',
    });

    try {
      const detailData = await getApprovalBatchById(item.batchId);
      setBatchDetailState((previousState) => ({
        ...previousState,
        isLoading: false,
        data: detailData,
      }));
    } catch (error) {
      toast.error(getErrorMessage(error, 'Không thể tải chi tiết lô duyệt.'));
      setBatchDetailState((previousState) => ({ ...previousState, isLoading: false }));
    }
  };

  const runRequestAction = async () => {
    const { type, item } = confirmState;
    if (!type) return;

    if (type === 'approve-all') {
      setIsApprovingAll(true);
      try {
        const response = await approveAllApprovalRequests({
          mode: 'best_effort',
          filter: {
            status: requestStatus || undefined,
            module: moduleName || undefined,
            search: debouncedSearch || undefined,
          },
        });

        showApprovalActionToast(response, 'Đã xử lý duyệt tất cả request.');
        removeRequestRowsFromCurrentCache(extractCompletedRequestIds(response));
        await refetchApprovalLists();
        closeConfirm();
      } catch (error) {
        toast.error(getErrorMessage(error, 'Không thể duyệt tất cả request.'));
      } finally {
        setIsApprovingAll(false);
      }
      return;
    }

    if (!item?.requestId) return;

    setBusyRequestId(item.requestId);
    try {
      let response = null;
      if (type === 'approve') {
        response = await approveApprovalRequest(item.requestId);
        showSingleApprovalActionToast(
          response,
          'Đã duyệt và xử lý yêu cầu.',
          'Duyệt yêu cầu chưa thành công.',
        );
      } else if (type === 'reject') {
        response = await rejectApprovalRequest(item.requestId);
        showSingleApprovalActionToast(
          response,
          'Đã từ chối yêu cầu.',
          'Từ chối yêu cầu chưa thành công.',
        );
      } else if (type === 'retry') {
        response = await retryApprovalRequest(item.requestId);
        showSingleApprovalActionToast(
          response,
          'Thử lại yêu cầu duyệt thành công.',
          'Thử lại yêu cầu duyệt chưa thành công.',
        );
      }

      removeRequestRowsFromCurrentCache([item.requestId]);
      await refetchApprovalLists();
      closeConfirm();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Không thể xử lý yêu cầu.'));
    } finally {
      setBusyRequestId('');
    }
  };

  const runBatchAction = async (
    action: string,
    payload: ApprovalBatchActionPayload = {},
  ) => {
    const batchId = batchDetailState.batchId;
    if (!batchId) return;

    setBatchDetailState((previousState) => ({ ...previousState, busyAction: action }));
    try {
      let response = null;
      if (action === 'approve-all') {
        response = await approveAllApprovalBatchRequests(batchId, payload);
      } else if (action === 'reject-all') {
        response = await rejectAllApprovalBatchRequests(batchId, payload);
      } else if (action === 'approve-selected') {
        response = await approveSelectedApprovalBatchRequests(batchId, payload);
      } else if (action === 'reject-selected') {
        response = await rejectSelectedApprovalBatchRequests(batchId, payload);
      }

      toast.success(response?.message || 'Đã xử lý lô duyệt thành công.');
      await refetchApprovalLists();

      const updatedDetail = await getApprovalBatchById(batchId);
      setBatchDetailState((previousState) => ({
        ...previousState,
        data: updatedDetail,
        busyAction: '',
      }));
    } catch (error) {
      setBatchDetailState((previousState) => ({ ...previousState, busyAction: '' }));
      toast.error(getErrorMessage(error, 'Không thể xử lý lô duyệt.'));
    }
  };

  const actionTitle =
    confirmState.type === 'approve'
      ? 'Duyệt yêu cầu'
      : confirmState.type === 'reject'
        ? 'Từ chối yêu cầu'
        : confirmState.type === 'retry'
          ? 'Thử lại yêu cầu'
          : 'Duyệt tất cả request';

  const actionMessage =
    confirmState.type === 'approve'
      ? `Bạn chắc chắn muốn duyệt request ${confirmState.item?.requestId}?`
      : confirmState.type === 'reject'
        ? `Bạn chắc chắn muốn từ chối request ${confirmState.item?.requestId}?`
        : confirmState.type === 'retry'
          ? `Bạn chắc chắn muốn thử lại request ${confirmState.item?.requestId}?`
          : 'Bạn chắc chắn muốn duyệt tất cả request theo bộ lọc hiện tại? Hệ thống sẽ duyệt theo thứ tự cũ đến mới để giữ đúng phụ thuộc dữ liệu.';

  const batchColumns: ColumnsType<ApprovalBatchItem> = [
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
          onClick={() => openBatchDetail(item)}
        />
      ),
    },
  ];

  const requestColumns: ColumnsType<ApprovalRequestItem> = [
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
              onClick={() => openDetail(item)}
            />
            {actionState.canApprove && (
              <RowActionButton
                variant="approve"
                icon={<CheckOutlined />}
                title="Duyệt"
                disabled={isBusy}
                onClick={() => setConfirmState({ isOpen: true, type: 'approve', item })}
              />
            )}
            {actionState.canReject && (
              <RowActionButton
                variant="reject"
                icon={<StopOutlined />}
                title="Từ chối"
                disabled={isBusy}
                onClick={() => setConfirmState({ isOpen: true, type: 'reject', item })}
              />
            )}
            {actionState.canRetry && (
              <RowActionButton
                variant="retry"
                icon={<RetweetOutlined />}
                title="Thử lại"
                disabled={isBusy}
                onClick={() => setConfirmState({ isOpen: true, type: 'retry', item })}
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
    <div className="approval-page">
      <PageHeader
        className="approval-header"
        infoClassName=""
        title="Quản lý duyệt thay đổi dữ liệu"
        description="Danh sách request/lô import cần duyệt."
        actions={
          <Button
            icon={<ReloadOutlined spin={activeQuery.isFetching} />}
            onClick={refetchApprovalLists}
            disabled={activeQuery.isFetching}
          >
            Làm mới danh sách
          </Button>
        }
      />

      <Card className="approval-toolbar" bordered={false}>
        <Flex gap="middle" wrap="wrap" justify="space-between" align="center" className="approval-toolbar-content">
          <Space wrap size={12}>
            <Select
              value={viewMode}
              options={APPROVAL_VIEW_OPTIONS}
              onChange={(value) => setViewMode(value as ApprovalViewMode)}
              style={{ minWidth: 150 }}
            />
            {viewMode === 'batch' ? (
              <Select
                value={batchStatus}
                options={BATCH_STATUS_OPTIONS}
                onChange={(value) => setBatchStatus(value as ApprovalBatchStatus)}
                style={{ minWidth: 150 }}
              />
            ) : (
              <Select
                value={requestStatus}
                options={REQUEST_STATUS_OPTIONS}
                onChange={(value) => setRequestStatus(value as ApprovalRequestStatus)}
                style={{ minWidth: 150 }}
              />
            )}
            <Select
              value={moduleName}
              options={MODULE_OPTIONS}
              onChange={setModuleName}
              className="approval-module-select"
              style={{ minWidth: 150 }}
            />
            <Input.Search
              allowClear
              value={searchInput}
              className="approval-search-box"
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder={
                viewMode === 'batch'
                  ? 'Tìm theo batchId, file import, người tạo...'
                  : 'Tìm theo requestId, targetId, người tạo...'
              }
            />
          </Space>
          <Space wrap size={12}>
            {viewMode === 'request' && ['PENDING', 'FAILED'].includes(requestStatus) && (
              <Button
                type="primary"
                loading={isApprovingAll}
                onClick={() => setConfirmState({ isOpen: true, type: 'approve-all', item: null })}
              >
                Duyệt tất cả
              </Button>
            )}
          </Space>
        </Flex>
      </Card>

      <Card className="approval-table-card" bordered={false}>
        <Table
          rowKey={(item) =>
            viewMode === 'batch'
              ? (item as ApprovalBatchItem).batchId || ''
              : (item as ApprovalRequestItem).requestId || ''
          }
          loading={activeQuery.isLoading}
          columns={
            viewMode === 'batch'
              ? (batchColumns as ColumnsType<any>)
              : (requestColumns as ColumnsType<any>)
          }
          dataSource={items}
          pagination={false}
          scroll={{ x: viewMode === 'batch' ? 1400 : 1700 }}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  viewMode === 'batch'
                    ? 'Không có lô duyệt nào.'
                    : 'Không có request nào.'
                }
              />
            ),
          }}
        />

        <Pagination total={total} page={page} limit={LIMIT} onPageChange={setPage} />
      </Card>

      <ConfirmationModal
        isOpen={confirmState.isOpen}
        onClose={closeConfirm}
        onConfirm={runRequestAction}
        title={actionTitle}
        message={actionMessage}
        confirmLabel="Xác nhận"
        cancelLabel="Hủy"
        isDanger={confirmState.type === 'reject'}
        isLoading={Boolean(busyRequestId) || isApprovingAll}
      />

      <ApprovalRequestDetailModal
        isOpen={detailState.isOpen}
        isLoading={detailState.isLoading}
        data={detailState.data}
        fallbackItem={detailState.item}
        onClose={closeDetail}
      />

      <ApprovalBatchDetailModal
        isOpen={batchDetailState.isOpen}
        isLoading={batchDetailState.isLoading}
        data={batchDetailState.data}
        busyAction={batchDetailState.busyAction}
        onClose={closeBatchDetail}
        onApproveAll={(payload) => runBatchAction('approve-all', payload)}
        onRejectAll={(payload) => runBatchAction('reject-all', payload)}
        onApproveSelected={(payload) => runBatchAction('approve-selected', payload)}
        onRejectSelected={(payload) => runBatchAction('reject-selected', payload)}
      />
    </div>
  );
};

export default ApprovalRequestListPage;
