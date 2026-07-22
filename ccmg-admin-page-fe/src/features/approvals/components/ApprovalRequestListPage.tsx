import { useEffect, useState } from 'react';
import { Button, Card } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import { toast } from 'react-toastify';

import ConfirmationModal from '../../../components/common/ConfirmationModal';
import PageHeader from '../../../components/common/PageHeader';
import Pagination from '../../../components/common/Pagination';
import ApprovalRequestDetailModal from './ApprovalRequestDetailModal/index';
import ApprovalBatchDetailModal from './ApprovalBatchDetailModal';
import ApprovalFilterBar from './ApprovalFilterBar';
import ApprovalBatchTable from './ApprovalBatchTable';
import ApprovalRequestTable from './ApprovalRequestTable';
import { useApprovalList } from '../hooks/useApprovalList';
import {
  approveAllApprovalBatchRequests,
  approveAllApprovalRequests,
  approveApprovalRequest,
  approveSelectedApprovalBatchRequests,
  getApprovalBatchById,
  getApprovalRequestById,
  rejectAllApprovalBatchRequests,
  rejectApprovalRequest,
  rejectSelectedApprovalBatchRequests,
  retryApprovalRequest,
} from 'features/approvals/api/approvalApi';
import type {
  ApprovalBatchActionPayload,
  ApprovalBatchDetail,
  ApprovalBatchItem,
  ApprovalRequestItem,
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

type ApprovalActionResultItem = {
  requestId?: string;
  status?: string;
  nextStatus?: string;
};

type ApprovalActionResponse = {
  message?: string;
  severity?: 'success' | 'warning' | 'error' | string;
  status?: string;
  apply?: {
    lastError?: string;
  };
  data?: {
    status?: string;
    results?: ApprovalActionResultItem[];
    apply?: {
      lastError?: string;
    };
  };
};

const getErrorMessage = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message || fallback : fallback;

const extractCompletedRequestIds = (response: ApprovalActionResponse) => {
  const resultItems = Array.isArray(response?.data?.results) ? response.data.results : [];
  return resultItems
    .filter(
      (result) =>
        result?.status === 'success' ||
        ['APPLIED', 'REJECTED'].includes(String(result?.nextStatus || '').trim()),
    )
    .map((result) => result.requestId)
    .filter((requestId): requestId is string => Boolean(requestId));
};

const showApprovalActionToast = (response: ApprovalActionResponse, fallbackMessage: string) => {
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

const getApprovalResponseData = (response: ApprovalActionResponse) => response?.data || response;

const showSingleApprovalActionToast = (
  response: ApprovalActionResponse,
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

const ApprovalRequestListPage = () => {
  const {
    viewMode,
    setViewMode,
    requestStatus,
    setRequestStatus,
    batchStatus,
    setBatchStatus,
    moduleName,
    setModuleName,
    searchInput,
    setSearchInput,
    page,
    setPage,
    activeQuery,
    items,
    total,
    LIMIT,
    refetchApprovalLists,
    removeRequestRowsFromCurrentCache,
  } = useApprovalList();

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

  useEffect(() => {
    setPage(1);
  }, [batchStatus, searchInput, moduleName, requestStatus, viewMode, setPage]);

  useEffect(() => {
    const parsedTotalPages = Number(activeQuery.data?.totalPages || 0);
    const fallbackTotalPages = Math.ceil(total / LIMIT);
    const totalPages =
      Number.isInteger(parsedTotalPages) && parsedTotalPages > 0
        ? parsedTotalPages
        : fallbackTotalPages > 0
          ? fallbackTotalPages
          : null;

    if (totalPages && page > totalPages) {
      setPage(totalPages);
    }
  }, [activeQuery.data?.totalPages, page, total, LIMIT, setPage]);

  const closeConfirm = () => {
    setConfirmState({ isOpen: false, type: '', item: null });
  };

  const closeDetail = () => {
    setDetailState({ isOpen: false, isLoading: false, item: null, data: null });
  };

  const closeBatchDetail = () => {
    setBatchDetailState({ isOpen: false, isLoading: false, batchId: '', data: null, busyAction: '' });
  };

  const openDetail = async (item: ApprovalRequestItem) => {
    if (!item?.requestId) return;

    setDetailState({ isOpen: true, isLoading: true, item, data: null });

    try {
      const detailData = await getApprovalRequestById(item.requestId);
      setDetailState((prev) => ({ ...prev, isLoading: false, data: detailData }));
    } catch (error) {
      toast.error(getErrorMessage(error, 'Không thể tải chi tiết request.'));
      setDetailState((prev) => ({ ...prev, isLoading: false }));
    }
  };

  const openBatchDetail = async (item: ApprovalBatchItem) => {
    if (!item?.batchId) return;

    setBatchDetailState({ isOpen: true, isLoading: true, batchId: item.batchId, data: null, busyAction: '' });

    try {
      const detailData = await getApprovalBatchById(item.batchId);
      setBatchDetailState((prev) => ({ ...prev, isLoading: false, data: detailData }));
    } catch (error) {
      toast.error(getErrorMessage(error, 'Không thể tải chi tiết lô duyệt.'));
      setBatchDetailState((prev) => ({ ...prev, isLoading: false }));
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
            search: searchInput || undefined,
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
        showSingleApprovalActionToast(response, 'Đã duyệt và xử lý yêu cầu.', 'Duyệt yêu cầu chưa thành công.');
      } else if (type === 'reject') {
        response = await rejectApprovalRequest(item.requestId);
        showSingleApprovalActionToast(response, 'Đã từ chối yêu cầu.', 'Từ chối yêu cầu chưa thành công.');
      } else if (type === 'retry') {
        response = await retryApprovalRequest(item.requestId);
        showSingleApprovalActionToast(response, 'Thử lại yêu cầu duyệt thành công.', 'Thử lại yêu cầu duyệt chưa thành công.');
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

  const runBatchAction = async (action: string, payload: ApprovalBatchActionPayload = {}) => {
    const batchId = batchDetailState.batchId;
    if (!batchId) return;

    setBatchDetailState((prev) => ({ ...prev, busyAction: action }));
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
      setBatchDetailState((prev) => ({ ...prev, data: updatedDetail, busyAction: '' }));
    } catch (error) {
      setBatchDetailState((prev) => ({ ...prev, busyAction: '' }));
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

      <ApprovalFilterBar
        viewMode={viewMode}
        requestStatus={requestStatus}
        batchStatus={batchStatus}
        moduleName={moduleName}
        searchInput={searchInput}
        isApprovingAll={isApprovingAll}
        onViewModeChange={setViewMode}
        onRequestStatusChange={setRequestStatus}
        onBatchStatusChange={setBatchStatus}
        onModuleNameChange={setModuleName}
        onSearchInputChange={setSearchInput}
        onApproveAll={() => setConfirmState({ isOpen: true, type: 'approve-all', item: null })}
      />

      <Card className="approval-table-card" bordered={false}>
        {viewMode === 'batch' ? (
          <ApprovalBatchTable
            items={items as ApprovalBatchItem[]}
            isLoading={activeQuery.isLoading}
            onOpenDetail={openBatchDetail}
          />
        ) : (
          <ApprovalRequestTable
            items={items as ApprovalRequestItem[]}
            isLoading={activeQuery.isLoading}
            isApprovingAll={isApprovingAll}
            busyRequestId={busyRequestId}
            onOpenDetail={openDetail}
            onApprove={(item) => setConfirmState({ isOpen: true, type: 'approve', item })}
            onReject={(item) => setConfirmState({ isOpen: true, type: 'reject', item })}
            onRetry={(item) => setConfirmState({ isOpen: true, type: 'retry', item })}
          />
        )}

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
