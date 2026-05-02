import React from 'react';
import PropTypes from 'prop-types';
import { FiX } from 'react-icons/fi';
import './ApprovalRequestDetailModal.css';

const FIELD_LABELS = {
    id: 'ID',
    category: 'Lĩnh vực',
    topicNumber: 'Chuyên đề',
    content: 'Nội dung',
    options: 'Đáp án',
    explanation: 'Giải thích',
    isLawUpdating: 'Đánh dấu luật thay đổi',
    isPriority: 'Đánh dấu ưu tiên',
    youtubeUrl: 'Youtube URL',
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
    isActive: 'Bật hiển thị',
    priority: 'Ưu tiên',
    startDate: 'Bắt đầu',
    endDate: 'Kết thúc',
    autoStartExecutedAt: 'Đã auto bật lúc',
    autoEndExecutedAt: 'Đã auto tắt lúc',
    name: 'Tên bộ đề',
    time: 'Thời gian làm bài',
    questions: 'Danh sách câu hỏi',
    questionCount: 'Số lượng câu hỏi',
};

const STATUS_LABELS = {
    PENDING: 'Chờ duyệt',
    APPROVED: 'Đã duyệt',
    APPLIED: 'Đã áp dụng',
    FAILED: 'Thất bại',
    REJECTED: 'Đã từ chối',
};

const OPERATION_LABELS = {
    CREATE: 'Tạo mới',
    UPDATE: 'Cập nhật',
    DELETE: 'Xóa',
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

const formatValueByField = (field, value) => {
    if (value === null || value === undefined || value === '') return '--';

    if (field === 'options' && Array.isArray(value)) {
        return value
            .map((item, index) => {
                const key = item?.key || String.fromCharCode(65 + index);
                const text = item?.text || '';
                const isCorrect = item?.isCorrect ? ' (Đúng)' : '';
                return `${key}. ${text}${isCorrect}`;
            })
            .join('\n');
    }

    if (Array.isArray(value)) {
        if (value.length === 0) return '--';
        // Mảng object (ví dụ questions của exam) cần hiển thị rõ từng phần tử thay vì "[object Object]".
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

const getRecordEntries = (record) => {
    if (!record || typeof record !== 'object') return [];
    return Object.entries(record).filter(([, value]) => value !== undefined);
};

const PreviewBlock = ({ title, record }) => {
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
                                <div className="approval-detail-field-label">{FIELD_LABELS[field] || field}</div>
                                <pre className="approval-detail-field-value">{formattedValue}</pre>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

PreviewBlock.propTypes = {
    title: PropTypes.string.isRequired,
    record: PropTypes.object,
};

PreviewBlock.defaultProps = {
    record: null,
};

const ApprovalRequestDetailModal = ({
    isOpen,
    isLoading,
    data,
    fallbackItem,
    onClose,
}) => {
    if (!isOpen) return null;

    const requestData = data || fallbackItem || {};
    const summary = requestData.summary || '--';
    const targetLabel = requestData.targetLabel || '--';
    const dependency = requestData.dependency || {};
    const changedFields = Array.isArray(requestData.preview?.changedFields)
        ? requestData.preview.changedFields
        : [];
    const rollback = requestData.rollback || {};
    const reviewedBy = requestData.review?.reviewedBy?.displayName
        || requestData.review?.reviewedBy?.username
        || '--';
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
                    <button type="button" className="approval-detail-close-btn" onClick={onClose}>
                        <FiX />
                    </button>
                </div>

                <div className="approval-detail-body">
                    {isLoading && <div className="approval-detail-loading">Đang tải chi tiết...</div>}

                    {!isLoading && (
                        <>
                            <div className="approval-detail-meta-grid">
                                <div><strong>Module:</strong> {MODULE_LABELS[requestData.module] || requestData.module || '--'}</div>
                                <div><strong>Thao tác:</strong> {OPERATION_LABELS[requestData.operation] || requestData.operation || '--'}</div>
                                <div><strong>Trạng thái:</strong> {STATUS_LABELS[requestData.status] || requestData.status || '--'}</div>
                                <div><strong>Mục tiêu:</strong> {targetLabel}</div>
                                <div><strong>Người duyệt:</strong> {reviewedBy}</div>
                                <div><strong>Thời gian duyệt:</strong> {reviewedAt}</div>
                                <div className="approval-detail-meta-full"><strong>Tóm tắt:</strong> {summary}</div>
                                {requestData.status === 'REJECTED' && rollback.status && (
                                    <div className="approval-detail-meta-full">
                                        <strong>Rollback test:</strong> {rollback.status === 'SUCCESS' ? 'Thành công' : 'Thất bại'}
                                        {rollback.lastError ? ` - ${rollback.lastError}` : ''}
                                    </div>
                                )}
                            </div>

                            {dependency?.isBlocked && (
                                <div className="approval-detail-blocked">
                                    <strong>Đang bị chặn:</strong> {dependency.reason || 'Có quan hệ phụ thuộc chưa xử lý.'}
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

ApprovalRequestDetailModal.propTypes = {
    isOpen: PropTypes.bool,
    isLoading: PropTypes.bool,
    data: PropTypes.object,
    fallbackItem: PropTypes.object,
    onClose: PropTypes.func.isRequired,
};

ApprovalRequestDetailModal.defaultProps = {
    isOpen: false,
    isLoading: false,
    data: null,
    fallbackItem: null,
};

export default ApprovalRequestDetailModal;
