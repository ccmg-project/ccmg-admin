import React from 'react';
import PropTypes from 'prop-types';
import { FiX } from 'react-icons/fi';
import './ApprovalBatchDetailModal.css';

const EMPTY_REQUEST_LIST = [];

const MODE_OPTIONS = [
    { value: 'best_effort', label: 'Best effort (duyệt được cái nào thì chạy cái đó)' },
    { value: 'strict', label: 'Strict (gặp lỗi là dừng lô)' },
];

const STATUS_LABELS = {
    PENDING: 'Chờ duyệt',
    APPROVED: 'Đã duyệt',
    APPLIED: 'Đã áp dụng',
    FAILED: 'Thất bại',
    REJECTED: 'Đã từ chối',
};

const MODULE_LABELS = {
    question: 'Câu hỏi',
    essay: 'Tự luận',
    exam: 'Bộ đề',
    dictionary: 'Từ điển',
    topic: 'Chủ đề',
    lesson: 'Bài học',
    announcement: 'Thông báo',
    banner: 'Banner quảng cáo',
    video_ad: 'Video quảng cáo',
};

const OPERATION_LABELS = {
    CREATE: 'Tạo mới',
    UPDATE: 'Cập nhật',
    DELETE: 'Xóa',
};

const isActionableRequest = (item) => item?.status === 'PENDING' || item?.status === 'FAILED';

const normalizeRequestId = (value) => {
    if (value === null || value === undefined) return '';
    return String(value).trim();
};

// Ưu tiên hiển thị STT gốc từ file import; nếu dữ liệu cũ chưa có thì fallback như trước.
const resolveBatchDisplayOrder = (item, index) => {
    const batchStt = item?.batchStt === null || item?.batchStt === undefined
        ? ''
        : String(item.batchStt).trim();
    if (batchStt) return batchStt;
    return item?.batchOrder || index + 1;
};

const isSameStringArray = (left = [], right = []) => {
    if (left.length !== right.length) return false;
    for (let index = 0; index < left.length; index += 1) {
        if (left[index] !== right[index]) return false;
    }
    return true;
};

const formatDateTime = (value) => {
    if (!value) return '--';
    try {
        return new Date(value).toLocaleString('vi-VN');
    } catch {
        return '--';
    }
};

const ApprovalBatchDetailModal = ({
    isOpen,
    isLoading,
    data,
    busyAction,
    onClose,
    onApproveAll,
    onRejectAll,
    onApproveSelected,
    onRejectSelected,
}) => {
    const [mode, setMode] = React.useState('best_effort');
    const [selectedRequestIds, setSelectedRequestIds] = React.useState([]);
    const syncedSelectionKeyRef = React.useRef('');

    // Dùng mảng rỗng cố định để tránh tạo reference mới ở mỗi render.
    const requests = Array.isArray(data?.requests) ? data.requests : EMPTY_REQUEST_LIST;

    const actionableRequestIds = React.useMemo(
        () => requests
            .filter(isActionableRequest)
            .map((item) => normalizeRequestId(item?.requestId))
            .filter(Boolean),
        [requests]
    );

    const actionableSelectionKey = React.useMemo(
        () => actionableRequestIds.join('|'),
        [actionableRequestIds]
    );

    React.useEffect(() => {
        if (!isOpen) return;

        /**
         * Chỉ đồng bộ state khi batch thay đổi hoặc danh sách request xử lý được thay đổi thật.
         * Cách này ngăn setState lặp vô hạn gây lỗi "Maximum update depth exceeded".
         */
        const currentSelectionKey = `${data?.batchId || ''}:${actionableSelectionKey}`;
        if (syncedSelectionKeyRef.current === currentSelectionKey) return;
        syncedSelectionKeyRef.current = currentSelectionKey;

        setMode((prevState) => (prevState === 'best_effort' ? prevState : 'best_effort'));
        setSelectedRequestIds((prevState) => (
            isSameStringArray(prevState, actionableRequestIds)
                ? prevState
                : actionableRequestIds
        ));
    }, [isOpen, data?.batchId, actionableRequestIds, actionableSelectionKey]);

    React.useEffect(() => {
        if (isOpen) return;
        // Reset khóa đồng bộ khi đóng modal để lần mở sau đồng bộ lại đầy đủ.
        syncedSelectionKeyRef.current = '';
    }, [isOpen]);

    if (!isOpen) return null;

    const selectedCount = selectedRequestIds.length;
    const actionableCount = actionableRequestIds.length;
    const isBusy = Boolean(busyAction);

    const allSelected = (
        actionableCount > 0
        && selectedCount === actionableCount
        && actionableRequestIds.every((item) => selectedRequestIds.includes(item))
    );

    const toggleRequest = (requestId) => {
        const normalizedRequestId = normalizeRequestId(requestId);
        if (!normalizedRequestId) return;

        setSelectedRequestIds((prevState) => (
            prevState.includes(normalizedRequestId)
                ? prevState.filter((id) => id !== normalizedRequestId)
                : [...prevState, normalizedRequestId]
        ));
    };

    const toggleSelectAll = () => {
        if (allSelected) {
            setSelectedRequestIds([]);
            return;
        }
        setSelectedRequestIds(actionableRequestIds);
    };

    const runApproveAll = () => onApproveAll({ mode });
    const runRejectAll = () => onRejectAll({ mode });
    const runApproveSelected = () => onApproveSelected({ mode, requestIds: selectedRequestIds });
    const runRejectSelected = () => onRejectSelected({ mode, requestIds: selectedRequestIds });

    return (
        <div className="approval-batch-detail-overlay" onClick={onClose}>
            <div className="approval-batch-detail-modal" onClick={(event) => event.stopPropagation()}>
                <div className="approval-batch-detail-header">
                    <div>
                        <h3>Chi tiết lô duyệt import</h3>
                        <p>{data?.batchId || '--'}</p>
                    </div>
                    <button type="button" className="approval-batch-detail-close-btn" onClick={onClose}>
                        <FiX />
                    </button>
                </div>

                <div className="approval-batch-detail-body">
                    {isLoading && <div className="approval-batch-detail-loading">Đang tải chi tiết lô...</div>}

                    {!isLoading && (
                        <>
                            <div className="approval-batch-meta-grid">
                                <div><strong>File:</strong> {data?.fileName || '--'}</div>
                                <div><strong>Sheet:</strong> {data?.sheetName || '--'}</div>
                                <div><strong>Module:</strong> {MODULE_LABELS[data?.module] || data?.module || '--'}</div>
                                <div><strong>Danh mục:</strong> {data?.category || '--'}</div>
                                <div><strong>Người import:</strong> {data?.createdBy?.displayName || data?.createdBy?.username || '--'}</div>
                                <div><strong>Tạo lúc:</strong> {formatDateTime(data?.createdAt)}</div>
                            </div>

                            <div className="approval-batch-summary-grid">
                                <div>Tổng: <strong>{data?.summary?.total || 0}</strong></div>
                                <div>Create: <strong>{data?.summary?.createCount || 0}</strong></div>
                                <div>Update: <strong>{data?.summary?.updateCount || 0}</strong></div>
                                <div>Pending: <strong>{data?.summary?.pendingCount || 0}</strong></div>
                                <div>Applied: <strong>{data?.summary?.appliedCount || 0}</strong></div>
                                <div>Rejected: <strong>{data?.summary?.rejectedCount || 0}</strong></div>
                                <div>Failed: <strong>{data?.summary?.failedCount || 0}</strong></div>
                                <div>Bỏ qua: <strong>{data?.summary?.skippedCount || 0}</strong></div>
                            </div>

                            <div className="approval-batch-action-row">
                                <div className="approval-batch-mode">
                                    <label htmlFor="batch-action-mode">Chế độ xử lý</label>
                                    <select
                                        id="batch-action-mode"
                                        value={mode}
                                        onChange={(event) => setMode(event.target.value)}
                                        disabled={isBusy}
                                    >
                                        {MODE_OPTIONS.map((item) => (
                                            <option key={item.value} value={item.value}>{item.label}</option>
                                        ))}
                                    </select>
                                </div>

                                <div className="approval-batch-buttons">
                                    <button
                                        type="button"
                                        className="batch-action-btn approve-all"
                                        onClick={runApproveAll}
                                        disabled={isBusy || actionableCount === 0}
                                    >
                                        Duyệt toàn bộ
                                    </button>
                                    <button
                                        type="button"
                                        className="batch-action-btn reject-all"
                                        onClick={runRejectAll}
                                        disabled={isBusy || actionableCount === 0}
                                    >
                                        Từ chối toàn bộ
                                    </button>
                                    <button
                                        type="button"
                                        className="batch-action-btn approve-selected"
                                        onClick={runApproveSelected}
                                        disabled={isBusy || selectedCount === 0}
                                    >
                                        Duyệt đã chọn ({selectedCount})
                                    </button>
                                    <button
                                        type="button"
                                        className="batch-action-btn reject-selected"
                                        onClick={runRejectSelected}
                                        disabled={isBusy || selectedCount === 0}
                                    >
                                        Từ chối đã chọn ({selectedCount})
                                    </button>
                                </div>
                            </div>

                            <div className="approval-batch-selection-row">
                                <label className="checkbox-inline">
                                    <input
                                        type="checkbox"
                                        checked={allSelected}
                                        disabled={isBusy || actionableCount === 0}
                                        onChange={toggleSelectAll}
                                    />
                                    Chọn tất cả request còn xử lý được ({actionableCount})
                                </label>
                            </div>

                            <div className="approval-batch-request-table-wrap">
                                <table className="approval-batch-request-table">
                                    <thead>
                                        <tr>
                                            <th>Chọn</th>
                                            <th>#</th>
                                            <th>Request</th>
                                            <th>Thao tác</th>
                                            <th>Tóm tắt</th>
                                            <th>Trạng thái</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {requests.length === 0 && (
                                            <tr>
                                                <td colSpan={6} className="approval-batch-empty-row">
                                                    Không có request trong lô.
                                                </td>
                                            </tr>
                                        )}
                                        {requests.map((item, index) => {
                                            const actionable = isActionableRequest(item);
                                            const normalizedRequestId = normalizeRequestId(item?.requestId);

                                            return (
                                                <tr key={normalizedRequestId || `${index}-empty-request-id`}>
                                                    <td>
                                                        <input
                                                            type="checkbox"
                                                            checked={selectedRequestIds.includes(normalizedRequestId)}
                                                            disabled={!actionable || isBusy || !normalizedRequestId}
                                                            onChange={() => toggleRequest(item?.requestId)}
                                                        />
                                                    </td>
                                                    <td>{resolveBatchDisplayOrder(item, index)}</td>
                                                    <td className="request-id-cell">{normalizedRequestId || '--'}</td>
                                                    <td>{OPERATION_LABELS[item.operation] || item.operation || '--'}</td>
                                                    <td>{item.summary || '--'}</td>
                                                    <td>
                                                        <span className={`status-badge status-${String(item.status || '').toLowerCase()}`}>
                                                            {STATUS_LABELS[item.status] || item.status || '--'}
                                                        </span>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};

ApprovalBatchDetailModal.propTypes = {
    isOpen: PropTypes.bool,
    isLoading: PropTypes.bool,
    data: PropTypes.object,
    busyAction: PropTypes.string,
    onClose: PropTypes.func.isRequired,
    onApproveAll: PropTypes.func.isRequired,
    onRejectAll: PropTypes.func.isRequired,
    onApproveSelected: PropTypes.func.isRequired,
    onRejectSelected: PropTypes.func.isRequired,
};

ApprovalBatchDetailModal.defaultProps = {
    isOpen: false,
    isLoading: false,
    data: null,
    busyAction: '',
};

export default ApprovalBatchDetailModal;
