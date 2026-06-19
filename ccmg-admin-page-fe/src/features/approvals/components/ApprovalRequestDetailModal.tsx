import React from 'react';
import './ApprovalRequestDetailModal.css';

type PreviewRecord = Record<string, unknown>;

type ApprovalDetailRequest = {
    requestId?: string;
    module?: string;
    operation?: string;
    status?: string;
    targetLabel?: string;
    summary?: string;
    dependencyState?: {
        isBlocked?: boolean;
        reason?: string;
    };
    preview?: {
        before?: PreviewRecord | null;
        after?: PreviewRecord | null;
        changedFields?: unknown;
    };
    rollback?: {
        status?: string;
        lastError?: string;
    };
    review?: {
        reviewedBy?: {
            displayName?: string;
            username?: string;
        };
        reviewedAt?: string | number | Date;
    };
};

type ApprovalRequestDetailModalProps = {
    isOpen?: boolean;
    isLoading?: boolean;
    data?: ApprovalDetailRequest | null;
    fallbackItem?: ApprovalDetailRequest | null;
    onClose: () => void;
};

type PreviewBlockProps = {
    title: string;
    record?: PreviewRecord | null;
};

const BULK_UPDATE_TOPIC_ACTION = 'bulk_update_topic_number';

const FIELD_LABELS: Record<string, string> = {
    id: 'ID',
    _id: 'ID',
    action: 'Thao tác hệ thống',
    category: 'Lĩnh vực',
    topicNumber: 'Chuyên đề',
    previousTopicNumbers: 'Chuyên đề trước',
    targetTopicNumber: 'Chuyên đề sau',
    previousStatuses: 'Trạng thái trước',
    targetStatus: 'Trạng thái sau',
    totalTargets: 'Tổng mục tiêu',
    resolvedTargets: 'Mục tiêu hợp lệ',
    changedCount: 'Số câu thay đổi',
    skippedCount: 'Số câu bỏ qua',
    sourceQuestionIds: 'ID câu hỏi nguồn',
    changedQuestionIds: 'ID câu hỏi thay đổi',
    unresolvedQuestionIds: 'ID câu hỏi không tìm thấy',
    items: 'Danh sách câu hỏi',
    content: 'Nội dung',
    options: 'Đáp án',
    explanation: 'Giải thích',
    isLawUpdating: 'Đánh dấu luật thay đổi',
    isPriority: 'Đánh dấu ưu tiên',
    youtubeUrl: 'Youtube URL',
    audioKey: 'Audio Key',
    term: 'Thuật ngữ',
    definition: 'Định nghĩa',
    linkedAnnotationCleanup: 'Kết quả gỡ chú thích liên quan',
    keywords: 'Từ khóa',
    isVerified: 'Đã xác thực',
    updatedAt: 'Cập nhật lúc',
    autoAnnotateEnabled: 'Tự động chú thích',
    annotations: 'Danh sách chú thích',
    topicName: 'Tên chủ đề',
    lessonName: 'Tên bài học',
    description: 'Mô tả',
    order: 'Thứ tự',
    topicId: 'ID chủ đề',
    imageUrl: 'Ảnh minh họa',
    videoUrl: 'Video quảng cáo',
    linkUrl: 'Đường dẫn đích',
    title: 'Tiêu đề',
    targetUrl: 'Đường dẫn',
    type: 'Loại tin',
    startDate: 'Bắt đầu',
    endDate: 'Kết thúc',
    autoStartExecutedAt: 'Đã auto bật lúc',
    autoEndExecutedAt: 'Đã auto tắt lúc',
    name: 'Tên bộ đề',
    time: 'Thời gian làm bài',
    questions: 'Danh sách câu hỏi',
    questionCount: 'Số lượng câu hỏi',
};

const STATUS_LABELS: Record<string, string> = {
    PENDING: 'Chờ duyệt',
    APPROVED: 'Đã duyệt',
    APPLIED: 'Đã áp dụng',
    FAILED: 'Thất bại',
    REJECTED: 'Đã từ chối',
};

const OPERATION_LABELS: Record<string, string> = {
    CREATE: 'Tạo mới',
    UPDATE: 'Cập nhật',
    DELETE: 'Xóa',
};

const MODULE_LABELS: Record<string, string> = {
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

const ACTION_LABELS: Record<string, string> = {
    [BULK_UPDATE_TOPIC_ACTION]: 'Cập nhật chuyên đề hàng loạt',
    bulk_update_status: 'Cập nhật trạng thái hàng loạt',
    bulk_delete_question: 'Xóa câu hỏi hàng loạt',
    sync_exam_history_snapshot: 'Đồng bộ lịch sử thi',
};

const QUESTION_STATUS_LABELS: Record<string, string> = {
    active: 'Active',
    inactive: 'Inactive',
    outDate: 'OutDate',
};

const FIELD_PRIORITY = [
    'action',
    'previousTopicNumbers',
    'targetTopicNumber',
    'previousStatuses',
    'targetStatus',
    'totalTargets',
    'resolvedTargets',
    'changedCount',
    'skippedCount',
    'items',
];

const BULK_TOPIC_NOISY_FIELDS = new Set([
    'topicNumber',
    'sourceQuestionIds',
    'changedQuestionIds',
    'unresolvedQuestionIds',
]);

const formatFieldLabel = (field: unknown): string => {
    const key = String(field || '');
    return FIELD_LABELS[key] || key;
};

const normalizeText = (value: unknown): string => String(value || '').replace(/\s+/g, ' ').trim();

const formatQuestionStatus = (value: unknown): string => {
    const status = String(value || '').trim();
    return QUESTION_STATUS_LABELS[status] || status || '--';
};

const getPreviewItemId = (item: PreviewRecord): string => String(item.id || item._id || '');

const isBulkTopicPreview = (record?: PreviewRecord | null): boolean =>
    String(record?.action || '') === BULK_UPDATE_TOPIC_ACTION && Array.isArray(record?.items);

const getFieldOrder = (field: string): number => {
    const index = FIELD_PRIORITY.indexOf(field);
    return index === -1 ? FIELD_PRIORITY.length : index;
};

/**
 * Sắp xếp item theo ID để hai cột trước/sau luôn đặt cùng một câu hỏi ở cùng vị trí.
 */
const sortPreviewItems = (items: PreviewRecord[]): PreviewRecord[] =>
    [...items].sort((left, right) => {
        const leftId = getPreviewItemId(left);
        const rightId = getPreviewItemId(right);
        return leftId.localeCompare(rightId, 'vi');
    });

/**
 * Rút gọn snapshot câu hỏi, chỉ giữ thông tin cần thiết cho việc duyệt thay đổi chuyên đề.
 */
const formatQuestionItem = (item: PreviewRecord, index: number): string => {
    const id = getPreviewItemId(item) || `#${index + 1}`;
    const category = normalizeText(item.category) || '--';
    const topicNumber = item.topicNumber === null || item.topicNumber === undefined ? '--' : String(item.topicNumber);
    const status = formatQuestionStatus(item.status);
    const content = normalizeText(item.content) || '--';
    const updatedAt = item.updatedAt ? new Date(item.updatedAt as string).toLocaleString('vi-VN') : '--';

    return [
        `${index + 1}. ID: ${id}`,
        `   Lĩnh vực: ${category}`,
        `   Chuyên đề: ${topicNumber}`,
        `   Trạng thái: ${status}`,
        `   Nội dung: ${content}`,
        `   Cập nhật lúc: ${updatedAt}`,
    ].join('\n');
};

const formatItemList = (value: unknown): string => {
    if (!Array.isArray(value) || value.length === 0) return '--';

    return sortPreviewItems(value as PreviewRecord[])
        .map((item, index) => formatQuestionItem(item, index))
        .join('\n\n');
};

const formatValueByField = (field: string, value: unknown): string => {
    if (value === null || value === undefined || value === '') return '--';

    if (field === 'action') {
        const action = String(value);
        return ACTION_LABELS[action] || action;
    }

    if (field === 'items') {
        return formatItemList(value);
    }

    if (field === 'previousStatuses' || field === 'targetStatus' || field === 'status') {
        const statuses = Array.isArray(value) ? value : [value];
        return statuses.map(formatQuestionStatus).join('\n') || '--';
    }

    if (field === 'options' && Array.isArray(value)) {
        return value
            .map((item, index) => {
                const option = item as Record<string, unknown>;
                const key = option?.key || String.fromCharCode(65 + index);
                const text = option?.text || '';
                const isCorrect = option?.isCorrect ? ' (Đúng)' : '';
                return `${key}. ${text}${isCorrect}`;
            })
            .join('\n');
    }

    if (Array.isArray(value)) {
        if (value.length === 0) return '--';
        return value
            .map((item) => {
                if (item === null || item === undefined) return '--';
                if (typeof item === 'object') {
                    try {
                        return JSON.stringify(item, null, 2);
                    } catch {
                        return String(item);
                    }
                }
                return String(item);
            })
            .join('\n');
    }

    if (typeof value === 'boolean') return value ? 'Có' : 'Không';
    if (typeof value === 'object') {
        try {
            return JSON.stringify(value, null, 2);
        } catch {
            return String(value);
        }
    }

    return String(value);
};

const getRecordEntries = (record?: PreviewRecord | null): [string, unknown][] => {
    if (!record || typeof record !== 'object') return [];

    const shouldHideBulkTopicNoise = isBulkTopicPreview(record);

    return Object.entries(record)
        .filter(([, value]) => value !== undefined)
        .filter(([field]) => !shouldHideBulkTopicNoise || !BULK_TOPIC_NOISY_FIELDS.has(field))
        .sort(([leftField], [rightField]) => {
            const priorityDiff = getFieldOrder(leftField) - getFieldOrder(rightField);
            return priorityDiff || leftField.localeCompare(rightField, 'vi');
        });
};

const PreviewBlock = ({ title, record }: PreviewBlockProps) => {
    const entries = getRecordEntries(record);

    return (
        <div className="approval-detail-preview-block">
            <h4>{title}</h4>
            {entries.length === 0 && <div className="approval-detail-empty">Không có dữ liệu.</div>}
            {entries.length > 0 && (
                <div className="approval-detail-fields">
                    {entries.map(([field, value]) => {
                        const formattedValue = formatValueByField(field, value);
                        return (
                            <div key={field} className="approval-detail-field-row">
                                <div className="approval-detail-field-label">{formatFieldLabel(field)}</div>
                                <pre className="approval-detail-field-value">{formattedValue}</pre>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

const ApprovalRequestDetailModal = ({
    isOpen = false,
    isLoading = false,
    data = null,
    fallbackItem = null,
    onClose,
}: ApprovalRequestDetailModalProps) => {
    if (!isOpen) return null;

    const requestData = data || fallbackItem || {};
    const summary = requestData.summary || '--';
    const targetLabel = requestData.targetLabel || '--';
    // Chi tiết request dùng cùng dependencyState với danh sách để cảnh báo không bị lệch contract.
    const dependencyState = requestData.dependencyState || {};
    const changedFields = Array.isArray(requestData.preview?.changedFields)
        ? requestData.preview.changedFields.map(formatFieldLabel)
        : [];
    const rollback = requestData.rollback || {};
    const reviewedBy =
        requestData.review?.reviewedBy?.displayName || requestData.review?.reviewedBy?.username || '--';
    const reviewedAt = requestData.review?.reviewedAt
        ? new Date(requestData.review.reviewedAt).toLocaleString('vi-VN')
        : '--';

    return (
        <div className="approval-detail-overlay" onClick={onClose}>
            <div className="approval-detail-modal" onClick={(event) => event.stopPropagation()}>
                <div className="approval-detail-header">
                    <div>
                        <h3>Chi tiết request duyệt</h3>
                        <p>{requestData.requestId || '--'}</p>
                    </div>
                    <button type="button" className="approval-detail-close-btn" onClick={onClose} aria-label="Đóng">
                        ×
                    </button>
                </div>

                <div className="approval-detail-body">
                    {isLoading && <div className="approval-detail-loading">Đang tải chi tiết...</div>}

                    {!isLoading && (
                        <>
                            <div className="approval-detail-meta-grid">
                                <div>
                                    <strong>Module:</strong> {MODULE_LABELS[requestData.module || ''] || requestData.module || '--'}
                                </div>
                                <div>
                                    <strong>Thao tác:</strong>{' '}
                                    {OPERATION_LABELS[requestData.operation || ''] || requestData.operation || '--'}
                                </div>
                                <div>
                                    <strong>Trạng thái:</strong> {STATUS_LABELS[requestData.status || ''] || requestData.status || '--'}
                                </div>
                                <div>
                                    <strong>Mục tiêu:</strong> {targetLabel}
                                </div>
                                <div>
                                    <strong>Người duyệt:</strong> {reviewedBy}
                                </div>
                                <div>
                                    <strong>Thời gian duyệt:</strong> {reviewedAt}
                                </div>
                                <div className="approval-detail-meta-full">
                                    <strong>Tóm tắt:</strong> {summary}
                                </div>
                                {requestData.status === 'REJECTED' && rollback.status && (
                                    <div className="approval-detail-meta-full">
                                        <strong>Rollback test:</strong> {rollback.status === 'SUCCESS' ? 'Thành công' : 'Thất bại'}
                                        {rollback.lastError ? ` - ${rollback.lastError}` : ''}
                                    </div>
                                )}
                            </div>

                            {dependencyState?.isBlocked && (
                                <div className="approval-detail-blocked">
                                    <strong>Đang bị chặn:</strong>{' '}
                                    {dependencyState.reason || 'Có quan hệ phụ thuộc chưa xử lý.'}
                                </div>
                            )}

                            {changedFields.length > 0 && (
                                <div className="approval-detail-changed-fields">
                                    <strong>Field thay đổi:</strong> {changedFields.join(', ')}
                                </div>
                            )}

                            <div className="approval-detail-preview-grid">
                                <PreviewBlock title="Trước thay đổi" record={requestData.preview?.before || null} />
                                <PreviewBlock title="Sau thay đổi" record={requestData.preview?.after || null} />
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};

export default ApprovalRequestDetailModal;
