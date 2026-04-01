import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { FiCheck, FiClock, FiEye, FiRefreshCw, FiRotateCw, FiX } from 'react-icons/fi';
import SearchInput from '../../../components/common/SearchInput';
import Pagination from '../../../components/common/Pagination';
import ConfirmationModal from '../../../components/common/ConfirmationModal';
import ApprovalRequestDetailModal from './ApprovalRequestDetailModal';
import useAppRefresh from '../../../hooks/useAppRefresh';
import useDebounce from '../../../hooks/useDebounce';
import { QUERY_KEYS } from '../../../constants/queryKeys';
import {
    listApprovalRequests,
    getApprovalRequestById,
    approveApprovalRequest,
    rejectApprovalRequest,
    retryApprovalRequest,
} from '../../../services/approvalApi';
import './ApprovalRequestListPage.css';

const STATUS_OPTIONS = [
    { value: 'PENDING', label: 'Chờ duyệt' },
    { value: 'FAILED', label: 'Thất bại' },
    { value: 'APPLIED', label: 'Đã áp dụng' },
    { value: 'REJECTED', label: 'Đã từ chối' },
];

const MODULE_OPTIONS = [
    { value: '', label: 'Tất cả module' },
    { value: 'question', label: 'Câu hỏi' },
    { value: 'essay', label: 'Tự luận' },
    { value: 'dictionary', label: 'Từ điển' },
    { value: 'topic', label: 'Chủ đề' },
    { value: 'lesson', label: 'Bài học' },
];

const formatDateTime = (value) => {
    if (!value) return '--';
    try {
        return new Date(value).toLocaleString('vi-VN');
    } catch {
        return '--';
    }
};

const getStatusLabel = (status) => {
    if (status === 'PENDING') return 'Chờ duyệt';
    if (status === 'APPROVED') return 'Đã duyệt';
    if (status === 'APPLIED') return 'Đã áp dụng';
    if (status === 'FAILED') return 'Thất bại';
    if (status === 'REJECTED') return 'Đã từ chối';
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
    if (moduleName === 'dictionary') return 'Từ điển';
    if (moduleName === 'topic') return 'Chủ đề';
    if (moduleName === 'lesson') return 'Bài học';
    return moduleName || '--';
};

const buildTargetLabel = (item) => {
    if (item?.targetLabel) return item.targetLabel;

    if (item?.module === 'question') {
        return `${item?.category || '--'} / ${item?.targetId || 'CREATE'}`;
    }
    if (item?.module === 'essay') {
        return item?.targetId || 'CREATE';
    }
    if (item?.module === 'dictionary') {
        return item?.targetId || 'CREATE';
    }
    if (item?.module === 'topic') {
        return `${item?.category || '--'} / ${item?.targetId || 'CREATE'}`;
    }
    if (item?.module === 'lesson') {
        return `${item?.category || '--'} / ${item?.targetId || 'CREATE'}`;
    }
    return item?.targetId || '--';
};

const getActionState = (item) => {
    const isBlocked = Boolean(item?.dependency?.isBlocked);

    if (item?.status === 'PENDING') {
        return { canApprove: !isBlocked, canReject: true, canRetry: false, isBlocked };
    }
    if (item?.status === 'FAILED') {
        return { canApprove: false, canReject: true, canRetry: !isBlocked, isBlocked };
    }
    return { canApprove: false, canReject: false, canRetry: false, isBlocked: false };
};

const ApprovalRequestListPage = () => {
    const { invalidate } = useAppRefresh();
    const [status, setStatus] = React.useState('PENDING');
    const [moduleName, setModuleName] = React.useState('');
    const [searchInput, setSearchInput] = React.useState('');
    const [page, setPage] = React.useState(1);
    const [busyRequestId, setBusyRequestId] = React.useState('');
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

    const debouncedSearch = useDebounce(searchInput, 300);
    const limit = 10;

    React.useEffect(() => {
        setPage(1);
    }, [status, moduleName, debouncedSearch]);

    const { data, isLoading, isFetching } = useQuery({
        queryKey: [QUERY_KEYS.APPROVAL_REQUESTS, status, moduleName, debouncedSearch, page, limit],
        queryFn: () => listApprovalRequests({
            status: status || undefined,
            module: moduleName || undefined,
            search: debouncedSearch || undefined,
            page,
            limit,
        }),
    });

    const items = data?.items || [];
    const total = data?.total || 0;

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
            setDetailState((prevState) => ({
                ...prevState,
                isLoading: false,
                data: detailData,
            }));
        } catch (error) {
            toast.error(error.message || 'Không thể tải chi tiết request.');
            setDetailState((prevState) => ({
                ...prevState,
                isLoading: false,
            }));
        }
    };

    const runAction = async () => {
        const { type, item } = confirmState;
        if (!type || !item?.requestId) return;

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
            closeConfirm();
        } catch (error) {
            toast.error(error.message || 'Không thể xử lý yêu cầu.');
        } finally {
            setBusyRequestId('');
        }
    };

    const actionTitle = confirmState.type === 'approve'
        ? 'Duyệt yêu cầu'
        : confirmState.type === 'reject'
            ? 'Từ chối yêu cầu'
            : 'Thử lại yêu cầu';

    const actionMessage = confirmState.type === 'approve'
        ? `Bạn chắc chắn muốn duyệt request ${confirmState.item?.requestId}?`
        : confirmState.type === 'reject'
            ? `Bạn chắc chắn muốn từ chối request ${confirmState.item?.requestId}?`
            : `Bạn chắc chắn muốn thử lại request ${confirmState.item?.requestId}?`;

    return (
        <div className="approval-page">
            <div className="approval-header">
                <div>
                    <h2>Quản lý duyệt thay đổi dữ liệu</h2>
                    <p>Danh sách request tạo/sửa/xóa đang chờ xử lý.</p>
                </div>
                <button
                    type="button"
                    className={`refresh-btn ${isFetching ? 'spinning' : ''}`}
                    onClick={() => invalidate([QUERY_KEYS.APPROVAL_REQUESTS])}
                    title="Làm mới danh sách"
                >
                    <FiRefreshCw />
                </button>
            </div>

            <div className="approval-toolbar">
                <div className="approval-filter-group">
                    {STATUS_OPTIONS.map((item) => (
                        <button
                            key={item.value}
                            type="button"
                            className={`status-btn ${status === item.value ? 'active' : ''}`}
                            onClick={() => setStatus(item.value)}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>

                <div className="approval-filter-right">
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
                        placeholder="Tìm theo requestId, targetId, người tạo..."
                        className="approval-search-box"
                    />
                </div>
            </div>

            <div className="approval-table-wrap">
                <table className="approval-table">
                    <thead>
                        <tr>
                            <th>Request</th>
                            <th>Module</th>
                            <th>Thao tác</th>
                            <th>Tóm tắt</th>
                            <th>Người tạo</th>
                            <th>Trạng thái</th>
                            <th>Thời gian</th>
                            <th>Hành động</th>
                        </tr>
                    </thead>
                    <tbody>
                        {isLoading && (
                            <tr>
                                <td colSpan={8} className="text-center py-4">Đang tải dữ liệu...</td>
                            </tr>
                        )}

                        {!isLoading && items.length === 0 && (
                            <tr>
                                <td colSpan={8} className="text-center py-4">Không có request nào.</td>
                            </tr>
                        )}

                        {!isLoading && items.map((item) => {
                            const actionState = getActionState(item);
                            const isBusy = busyRequestId === item.requestId;
                            const targetLabel = buildTargetLabel(item);
                            const summaryText = item.summary || `${getOperationLabel(item.operation)} ${item.module || 'dữ liệu'}: ${targetLabel}`;
                            const blockReason = item?.dependency?.reason || '';
                            const rollbackStatus = item?.rollback?.status || '';
                            const rollbackError = item?.rollback?.lastError || '';

                            return (
                                <tr key={item.requestId}>
                                    <td>
                                        <div className="request-code">{item.requestId}</div>
                                    </td>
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
                                            {getStatusLabel(item.status)}
                                        </span>
                                    </td>
                                    <td>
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
                onConfirm={runAction}
                title={actionTitle}
                message={actionMessage}
                confirmLabel="Xác nhận"
                cancelLabel="Hủy"
                isDanger={confirmState.type === 'reject'}
                isLoading={Boolean(busyRequestId)}
            />

            <ApprovalRequestDetailModal
                isOpen={detailState.isOpen}
                isLoading={detailState.isLoading}
                data={detailState.data}
                fallbackItem={detailState.item}
                onClose={closeDetail}
            />
        </div>
    );
};

export default ApprovalRequestListPage;
