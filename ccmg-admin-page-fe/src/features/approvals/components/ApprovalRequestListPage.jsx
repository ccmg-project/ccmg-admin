import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { FiCheck, FiClock, FiEye, FiRefreshCw, FiRotateCw, FiX } from 'react-icons/fi';
import SearchInput from '../../../components/common/SearchInput';
import Pagination from '../../../components/common/Pagination';
import ConfirmationModal from '../../../components/common/ConfirmationModal';
import ApprovalRequestDetailModal from './ApprovalRequestDetailModal';
import ApprovalBatchDetailModal from './ApprovalBatchDetailModal';
import useAppRefresh from '../../../hooks/useAppRefresh';
import useDebounce from '../../../hooks/useDebounce';
import { QUERY_KEYS } from '../../../constants/queryKeys';
import {
    listApprovalRequests,
    getApprovalRequestById,
    approveApprovalRequest,
    approveAllApprovalRequests,
    rejectApprovalRequest,
    retryApprovalRequest,
    listApprovalBatches,
    getApprovalBatchById,
    approveAllApprovalBatchRequests,
    rejectAllApprovalBatchRequests,
    approveSelectedApprovalBatchRequests,
    rejectSelectedApprovalBatchRequests,
} from '../../../services/approvalApi';
import './ApprovalRequestListPage.css';

const VIEW_OPTIONS = [
    { value: 'batch', label: 'Theo lô import' },
    { value: 'request', label: 'Theo request' },
];

const REQUEST_STATUS_OPTIONS = [
    { value: 'PENDING', label: 'Chờ duyệt' },
    { value: 'FAILED', label: 'Thất bại' },
    { value: 'APPLIED', label: 'Đã áp dụng' },
    { value: 'REJECTED', label: 'Đã từ chối' },
];

const BATCH_STATUS_OPTIONS = [
    { value: '', label: 'Tất cả lô' },
    { value: 'PENDING_ALL', label: 'Chờ duyệt toàn bộ' },
    { value: 'PENDING_PARTIAL', label: 'Chờ duyệt một phần' },
    { value: 'APPLIED_ALL', label: 'Đã áp dụng hết' },
    { value: 'REJECTED_ALL', label: 'Đã từ chối hết' },
    { value: 'PARTIAL_DONE', label: 'Đã xử lý một phần' },
];

const MODULE_OPTIONS = [
    { value: '', label: 'Tất cả module' },
    { value: 'question', label: 'Câu hỏi' },
    { value: 'essay', label: 'Tự luận' },
    { value: 'exam', label: 'Bộ đề' },
    { value: 'dictionary', label: 'Từ điển' },
    { value: 'topic', label: 'Chủ đề' },
    { value: 'lesson', label: 'Bài học' },
    { value: 'announcement', label: 'Thông báo' },
    { value: 'banner', label: 'Banner quảng cáo' },
    { value: 'video_ad', label: 'Video quảng cáo' },
];

const formatDateTime = (value) => {
    if (!value) return '--';
    try {
        return new Date(value).toLocaleString('vi-VN');
    } catch {
        return '--';
    }
};

const getRequestStatusLabel = (status) => {
    if (status === 'PENDING') return 'Chờ duyệt';
    if (status === 'APPROVED') return 'Đã duyệt';
    if (status === 'APPLIED') return 'Đã áp dụng';
    if (status === 'FAILED') return 'Thất bại';
    if (status === 'REJECTED') return 'Đã từ chối';
    return status || '--';
};

const getBatchStatusLabel = (status) => {
    if (status === 'PENDING_ALL') return 'Chờ duyệt toàn bộ';
    if (status === 'PENDING_PARTIAL') return 'Chờ duyệt một phần';
    if (status === 'APPLIED_ALL') return 'Đã áp dụng hết';
    if (status === 'REJECTED_ALL') return 'Đã từ chối hết';
    if (status === 'PARTIAL_DONE') return 'Đã xử lý một phần';
    return status || '--';
};

const getOperationLabel = (operation) => {
    if (operation === 'CREATE') return 'Tạo mới';
    if (operation === 'UPDATE') return 'Cập nhật';
    if (operation === 'DELETE') return 'Xóa';
    return operation || '--';
};

const getModuleLabel = (moduleName) => {
    if (moduleName === 'question') return 'Câu hỏi';
    if (moduleName === 'essay') return 'Tự luận';
    if (moduleName === 'exam') return 'Bộ đề';
    if (moduleName === 'dictionary') return 'Từ điển';
    if (moduleName === 'topic') return 'Chủ đề';
    if (moduleName === 'lesson') return 'Bài học';
    if (moduleName === 'announcement') return 'Thông báo';
    if (moduleName === 'banner') return 'Banner quảng cáo';
    if (moduleName === 'video_ad') return 'Video quảng cáo';
    return moduleName || '--';
};

const buildTargetLabel = (item) => {
    if (item?.targetLabel) return item.targetLabel;
    // Các module theo category (gồm cả exam) hiển thị nhất quán theo "Danh mục / Target".
    if (item?.module === 'question') return `${item?.category || '--'} / ${item?.targetId || 'CREATE'}`;
    if (item?.module === 'exam') return `${item?.category || '--'} / ${item?.targetId || 'CREATE'}`;
    if (item?.module === 'topic') return `${item?.category || '--'} / ${item?.targetId || 'CREATE'}`;
    if (item?.module === 'lesson') return `${item?.category || '--'} / ${item?.targetId || 'CREATE'}`;
    if (item?.module === 'banner') return item?.targetId || 'CREATE';
    if (item?.module === 'video_ad') return item?.targetId || 'CREATE';
    return item?.targetId || 'CREATE';
};

const getActionState = (item) => {
    const isBlocked = Boolean(item?.dependency?.isBlocked);
    if (item?.status === 'PENDING') return { canApprove: !isBlocked, canReject: true, canRetry: false, isBlocked };
    if (item?.status === 'FAILED') return { canApprove: false, canReject: true, canRetry: !isBlocked, isBlocked };
    return { canApprove: false, canReject: false, canRetry: false, isBlocked: false };
};

const ApprovalRequestListPage = () => {
    const { invalidate } = useAppRefresh();
    const [viewMode, setViewMode] = React.useState('batch');
    const [requestStatus, setRequestStatus] = React.useState('PENDING');
    const [batchStatus, setBatchStatus] = React.useState('');
    const [moduleName, setModuleName] = React.useState('');
    const [searchInput, setSearchInput] = React.useState('');
    const [page, setPage] = React.useState(1);
    const [busyRequestId, setBusyRequestId] = React.useState('');
    const [isApprovingAll, setIsApprovingAll] = React.useState(false);
    const [confirmState, setConfirmState] = React.useState({
        isOpen: false,
        type: '',
        item: null,
    });
    const [detailState, setDetailState] = React.useState({
        isOpen: false,
        isLoading: false,
        item: null,
        data: null,
    });
    const [batchDetailState, setBatchDetailState] = React.useState({
        isOpen: false,
        isLoading: false,
        batchId: '',
        data: null,
        busyAction: '',
    });

    const debouncedSearch = useDebounce(searchInput, 300);
    const limit = 10;

    React.useEffect(() => {
        setPage(1);
    }, [viewMode, requestStatus, batchStatus, moduleName, debouncedSearch]);

    const requestQuery = useQuery({
        queryKey: [QUERY_KEYS.APPROVAL_REQUESTS, requestStatus, moduleName, debouncedSearch, page, limit],
        queryFn: () => listApprovalRequests({
            status: requestStatus || undefined,
            module: moduleName || undefined,
            search: debouncedSearch || undefined,
            page,
            limit,
        }),
        enabled: viewMode === 'request',
    });

    const batchQuery = useQuery({
        queryKey: [QUERY_KEYS.APPROVAL_BATCHES, batchStatus, moduleName, debouncedSearch, page, limit],
        queryFn: () => listApprovalBatches({
            status: batchStatus || undefined,
            module: moduleName || undefined,
            search: debouncedSearch || undefined,
            page,
            limit,
        }),
        enabled: viewMode === 'batch',
    });

    const activeQuery = viewMode === 'batch' ? batchQuery : requestQuery;
    const items = activeQuery.data?.items || [];
    const total = activeQuery.data?.total || 0;

    React.useEffect(() => {
        const parsedTotalPages = Number.parseInt(activeQuery.data?.totalPages, 10);
        const fallbackTotalPages = Math.ceil((Number(activeQuery.data?.total) || 0) / limit);
        const totalPages = Number.isInteger(parsedTotalPages) && parsedTotalPages > 0
            ? parsedTotalPages
            : fallbackTotalPages > 0
                ? fallbackTotalPages
                : null;

        // Chỉ hiệu chỉnh trang khi backend đã trả về tổng trang hợp lệ, tránh kéo người dùng về trang 1 lúc dữ liệu đang tải.
        if (!totalPages) return;
        if (page > totalPages) {
            setPage(totalPages);
        }
    }, [activeQuery.data?.totalPages, activeQuery.data?.total, page, limit]);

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

    const openDetail = async (item) => {
        if (!item?.requestId) return;
        setDetailState({
            isOpen: true,
            isLoading: true,
            item,
            data: null,
        });
        try {
            const detailData = await getApprovalRequestById(item.requestId);
            setDetailState((prevState) => ({ ...prevState, isLoading: false, data: detailData }));
        } catch (error) {
            toast.error(error.message || 'Không thể tải chi tiết request.');
            setDetailState((prevState) => ({ ...prevState, isLoading: false }));
        }
    };

    const openBatchDetail = async (item) => {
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
            setBatchDetailState((prevState) => ({ ...prevState, isLoading: false, data: detailData }));
        } catch (error) {
            toast.error(error.message || 'Không thể tải chi tiết lô duyệt.');
            setBatchDetailState((prevState) => ({ ...prevState, isLoading: false }));
        }
    };

    const runRequestAction = async () => {
        const { type, item } = confirmState;
        if (!type) return;

        if (type === 'approve-all') {
            setIsApprovingAll(true);
            try {
                const response = await approveAllApprovalRequests({
                    mode: 'strict',
                    status: requestStatus || undefined,
                    module: moduleName || undefined,
                    search: debouncedSearch || undefined,
                });
                toast.success(response?.message || 'Đã xử lý duyệt tất cả request.');
                await invalidate([QUERY_KEYS.APPROVAL_REQUESTS]);
                await invalidate([QUERY_KEYS.APPROVAL_BATCHES]);
                closeConfirm();
            } catch (error) {
                toast.error(error.message || 'Không thể duyệt tất cả request.');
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
                toast.success(response?.message || 'Đã duyệt và xử lý yêu cầu.');
            } else if (type === 'reject') {
                response = await rejectApprovalRequest(item.requestId);
                toast.success(response?.message || 'Đã từ chối yêu cầu.');
            } else if (type === 'retry') {
                response = await retryApprovalRequest(item.requestId);
                toast.success(response?.message || 'Đã thử lại yêu cầu.');
            }

            await invalidate([QUERY_KEYS.APPROVAL_REQUESTS]);
            await invalidate([QUERY_KEYS.APPROVAL_BATCHES]);
            closeConfirm();
        } catch (error) {
            toast.error(error.message || 'Không thể xử lý yêu cầu.');
        } finally {
            setBusyRequestId('');
        }
    };

    const runBatchAction = async (action, payload = {}) => {
        const batchId = batchDetailState.batchId;
        if (!batchId) return;

        setBatchDetailState((prevState) => ({ ...prevState, busyAction: action }));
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

            await Promise.all([
                invalidate([QUERY_KEYS.APPROVAL_BATCHES]),
                invalidate([QUERY_KEYS.APPROVAL_REQUESTS]),
            ]);

            const updatedDetail = await getApprovalBatchById(batchId);
            setBatchDetailState((prevState) => ({
                ...prevState,
                data: updatedDetail,
                busyAction: '',
            }));
        } catch (error) {
            setBatchDetailState((prevState) => ({ ...prevState, busyAction: '' }));
            toast.error(error.message || 'Không thể xử lý lô duyệt.');
        }
    };

    const actionTitle = confirmState.type === 'approve'
        ? 'Duyệt yêu cầu'
        : confirmState.type === 'reject'
            ? 'Từ chối yêu cầu'
            : confirmState.type === 'retry'
                ? 'Thử lại yêu cầu'
                : 'Duyệt tất cả request';

    const actionMessage = confirmState.type === 'approve'
        ? `Bạn chắc chắn muốn duyệt request ${confirmState.item?.requestId}?`
        : confirmState.type === 'reject'
            ? `Bạn chắc chắn muốn từ chối request ${confirmState.item?.requestId}?`
            : confirmState.type === 'retry'
                ? `Bạn chắc chắn muốn thử lại request ${confirmState.item?.requestId}?`
                : 'Bạn chắc chắn muốn duyệt tất cả request theo bộ lọc hiện tại? Hệ thống sẽ duyệt theo thứ tự cũ đến mới để giữ đúng phụ thuộc dữ liệu.';

    return (
        <div className="approval-page">
            <div className="approval-header">
                <div>
                    <h2>Quản lý duyệt thay đổi dữ liệu</h2>
                    <p>Danh sách request/lô import cần duyệt.</p>
                </div>
                <button
                    type="button"
                    className={`refresh-btn ${activeQuery.isFetching ? 'spinning' : ''}`}
                    onClick={() => invalidate([viewMode === 'batch' ? QUERY_KEYS.APPROVAL_BATCHES : QUERY_KEYS.APPROVAL_REQUESTS])}
                    title="Làm mới danh sách"
                >
                    <FiRefreshCw />
                </button>
            </div>

            <div className="approval-view-toggle">
                {VIEW_OPTIONS.map((item) => (
                    <button
                        key={item.value}
                        type="button"
                        className={`view-btn ${viewMode === item.value ? 'active' : ''}`}
                        onClick={() => setViewMode(item.value)}
                    >
                        {item.label}
                    </button>
                ))}
            </div>

            <div className="approval-toolbar">
                <div className="approval-filter-group">
                    {(viewMode === 'batch' ? BATCH_STATUS_OPTIONS : REQUEST_STATUS_OPTIONS).map((item) => (
                        <button
                            key={item.value || 'all'}
                            type="button"
                            className={`
                                status-btn
                                ${(viewMode === 'batch' ? batchStatus : requestStatus) === item.value ? 'active' : ''}
                            `}
                            onClick={() => {
                                if (viewMode === 'batch') setBatchStatus(item.value);
                                else setRequestStatus(item.value);
                            }}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>

                <div className="approval-filter-right">
                    {viewMode === 'request' && ['PENDING', 'FAILED'].includes(requestStatus) && (
                        <button
                            type="button"
                            className="approval-bulk-approve-btn"
                            disabled={isApprovingAll}
                            onClick={() => setConfirmState({ isOpen: true, type: 'approve-all', item: null })}
                        >
                            Duyệt tất cả
                        </button>
                    )}

                    <select
                        className="approval-module-select"
                        value={moduleName}
                        onChange={(event) => setModuleName(event.target.value)}
                    >
                        {MODULE_OPTIONS.map((item) => (
                            <option key={item.value || 'all'} value={item.value}>{item.label}</option>
                        ))}
                    </select>

                    <SearchInput
                        value={searchInput}
                        onChange={(event) => setSearchInput(event.target.value)}
                        placeholder={viewMode === 'batch'
                            ? 'Tìm theo batchId, file import, người tạo...'
                            : 'Tìm theo requestId, targetId, người tạo...'}
                        className="approval-search-box"
                    />
                </div>
            </div>

            <div className="approval-table-wrap">
                {viewMode === 'batch' && (
                    <table className="approval-table">
                        <thead>
                            <tr>
                                <th>Batch</th>
                                <th>Module</th>
                                <th>File import</th>
                                <th>Tóm tắt lô</th>
                                <th>Người tạo</th>
                                <th>Trạng thái</th>
                                <th>Thời gian</th>
                                <th>Hành động</th>
                            </tr>
                        </thead>
                        <tbody>
                            {activeQuery.isLoading && (
                                <tr>
                                    <td colSpan={8} className="text-center py-4">Đang tải dữ liệu...</td>
                                </tr>
                            )}
                            {!activeQuery.isLoading && items.length === 0 && (
                                <tr>
                                    <td colSpan={8} className="text-center py-4">Không có lô duyệt nào.</td>
                                </tr>
                            )}
                            {!activeQuery.isLoading && items.map((item) => (
                                <tr key={item.batchId}>
                                    <td>
                                        <div className="request-code">{item.batchId}</div>
                                    </td>
                                    <td>{getModuleLabel(item.module)}</td>
                                    <td>
                                        <div className="request-summary">{item.fileName || '--'}</div>
                                        <div className="request-target">Sheet: {item.sheetName || '--'}</div>
                                    </td>
                                    <td>
                                        <div className="batch-summary-line">
                                            Tổng: <strong>{item.summary?.total || 0}</strong>
                                            {' | '}Create: <strong>{item.summary?.createCount || 0}</strong>
                                            {' | '}Update: <strong>{item.summary?.updateCount || 0}</strong>
                                        </div>
                                        <div className="batch-summary-line">
                                            Pending: <strong>{item.summary?.pendingCount || 0}</strong>
                                            {' | '}Applied: <strong>{item.summary?.appliedCount || 0}</strong>
                                            {' | '}Rejected: <strong>{item.summary?.rejectedCount || 0}</strong>
                                            {' | '}Failed: <strong>{item.summary?.failedCount || 0}</strong>
                                        </div>
                                    </td>
                                    <td>{item.createdBy?.displayName || item.createdBy?.username || '--'}</td>
                                    <td>
                                        <span className={`status-badge status-${String(item.status || '').toLowerCase()}`}>
                                            {getBatchStatusLabel(item.status)}
                                        </span>
                                    </td>
                                    <td>{formatDateTime(item.createdAt)}</td>
                                    <td>
                                        <div className="action-group">
                                            <button
                                                type="button"
                                                className="action-btn detail"
                                                title="Xem chi tiết lô"
                                                onClick={() => openBatchDetail(item)}
                                            >
                                                <FiEye />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}

                {viewMode === 'request' && (
                    <table className="approval-table">
                        <thead>
                            <tr>
                                <th>Request</th>
                                <th>Module</th>
                                <th>Thao tác</th>
                                <th>Tóm tắt</th>
                                <th>Người tạo</th>
                                <th>Trạng thái</th>
                                <th>Thời gian tạo</th>
                                <th>Người duyệt</th>
                                <th>Thời gian duyệt</th>
                                <th>Hành động</th>
                            </tr>
                        </thead>
                        <tbody>
                            {activeQuery.isLoading && (
                                <tr>
                                    <td colSpan={10} className="text-center py-4">Đang tải dữ liệu...</td>
                                </tr>
                            )}
                            {!activeQuery.isLoading && items.length === 0 && (
                                <tr>
                                    <td colSpan={10} className="text-center py-4">Không có request nào.</td>
                                </tr>
                            )}
                            {!activeQuery.isLoading && items.map((item) => {
                                const actionState = getActionState(item);
                                const isBusy = isApprovingAll || busyRequestId === item.requestId;
                                const targetLabel = buildTargetLabel(item);
                                const summaryText = item.summary || `${getOperationLabel(item.operation)} ${item.module || 'dữ liệu'}: ${targetLabel}`;
                                const blockReason = item?.dependency?.reason || '';
                                const rollbackStatus = item?.rollback?.status || '';
                                const rollbackError = item?.rollback?.lastError || '';
                                const reviewedBy = item?.review?.reviewedBy?.displayName || item?.review?.reviewedBy?.username || '--';
                                const reviewedAt = formatDateTime(item?.review?.reviewedAt);

                                return (
                                    <tr key={item.requestId}>
                                        <td><div className="request-code">{item.requestId}</div></td>
                                        <td>{getModuleLabel(item.module)}</td>
                                        <td>{getOperationLabel(item.operation)}</td>
                                        <td>
                                            <div className="request-summary">{summaryText}</div>
                                            <div className="request-target">{targetLabel}</div>
                                            {actionState.isBlocked && (
                                                <div className="dependency-line" title={blockReason}>
                                                    Bị chặn: {blockReason}
                                                </div>
                                            )}
                                        </td>
                                        <td>{item.requestedBy?.displayName || item.requestedBy?.username || '--'}</td>
                                        <td>
                                            <span className={`status-badge status-${String(item.status || '').toLowerCase()}`}>
                                                {getRequestStatusLabel(item.status)}
                                            </span>
                                        </td>
                                        <td>
                                            {/* Cột thời gian tạo hiển thị kèm trạng thái apply/rollback để đối chiếu nhanh. */}
                                            <div>{formatDateTime(item.createdAt)}</div>
                                            {item.apply?.lastError && (
                                                <div className="error-line" title={item.apply.lastError}>
                                                    Lỗi: {item.apply.lastError}
                                                </div>
                                            )}
                                            {item.status === 'REJECTED' && rollbackStatus === 'SUCCESS' && (
                                                <div className="success-line">Rollback test: Thành công</div>
                                            )}
                                            {item.status === 'REJECTED' && rollbackStatus === 'FAILED' && (
                                                <div className="error-line" title={rollbackError}>
                                                    Rollback test lỗi: {rollbackError || 'Không xác định'}
                                                </div>
                                            )}
                                        </td>
                                        <td>{reviewedBy}</td>
                                        <td>{reviewedAt}</td>
                                        <td>
                                            <div className="action-group">
                                                <button
                                                    type="button"
                                                    className="action-btn detail"
                                                    title="Xem chi tiết"
                                                    disabled={isBusy}
                                                    onClick={() => openDetail(item)}
                                                >
                                                    <FiEye />
                                                </button>

                                                {actionState.canApprove && (
                                                    <button
                                                        type="button"
                                                        className="action-btn approve"
                                                        title="Duyệt"
                                                        disabled={isBusy}
                                                        onClick={() => setConfirmState({ isOpen: true, type: 'approve', item })}
                                                    >
                                                        <FiCheck />
                                                    </button>
                                                )}

                                                {actionState.canReject && (
                                                    <button
                                                        type="button"
                                                        className="action-btn reject"
                                                        title="Từ chối"
                                                        disabled={isBusy}
                                                        onClick={() => setConfirmState({ isOpen: true, type: 'reject', item })}
                                                    >
                                                        <FiX />
                                                    </button>
                                                )}

                                                {actionState.canRetry && (
                                                    <button
                                                        type="button"
                                                        className="action-btn retry"
                                                        title="Thử lại"
                                                        disabled={isBusy}
                                                        onClick={() => setConfirmState({ isOpen: true, type: 'retry', item })}
                                                    >
                                                        <FiRotateCw />
                                                    </button>
                                                )}

                                                {!actionState.canApprove && !actionState.canReject && !actionState.canRetry && (
                                                    <span className="status-done">
                                                        <FiClock />
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                )}
            </div>

            <Pagination
                total={total}
                page={page}
                limit={limit}
                onPageChange={setPage}
            />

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
