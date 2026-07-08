import React from 'react';
import { Modal } from 'antd';
import type { ApprovalDetailRequest } from './types';
import { formatFieldLabel } from './approval-format.util';
import ApprovalDetailMeta from './ApprovalDetailMeta';
import ApprovalPreviewBlock from './ApprovalPreviewBlock';
import '../ApprovalRequestDetailModal.css';

type ApprovalRequestDetailModalProps = {
    isOpen?: boolean;
    isLoading?: boolean;
    data?: ApprovalDetailRequest | null;
    fallbackItem?: ApprovalDetailRequest | null;
    onClose: () => void;
};

/**
 * Modal hiển thị thông tin chi tiết một yêu cầu duyệt (bao gồm thông tin chung và phần preview dữ liệu trước/sau thay đổi).
 * Đã được tái cấu trúc (refactor) để code gọn gàng, chia nhỏ file và dễ dàng bảo trì.
 */
const ApprovalRequestDetailModal = ({
    isOpen = false,
    isLoading = false,
    data = null,
    fallbackItem = null,
    onClose,
}: ApprovalRequestDetailModalProps) => {
    // Ưu tiên sử dụng data truyền vào, nếu không có thì dùng fallback
    const requestData = data || fallbackItem || {};
    
    // dependencyState dùng chung cho chi tiết và danh sách để hiển thị trạng thái bị chặn
    const dependencyState = requestData.dependencyState || {};
    
    // Trích xuất các trường bị thay đổi (nếu có)
    const changedFields = Array.isArray(requestData.preview?.changedFields)
        ? requestData.preview.changedFields.map(formatFieldLabel)
        : [];

    return (
        <Modal
            title={`Chi tiết request duyệt - ${requestData.requestId || '--'}`}
            open={isOpen}
            onCancel={onClose}
            footer={null}
            width={850} // Giới hạn chiều ngang vừa phải, không quá bự
            centered
            className="approval-detail-modal"
        >
            {/* Vùng chứa body có thanh cuộn riêng, đảm bảo modal luôn nằm gọn trên màn hình có khoảng hở trên/dưới */}
            <div 
                className="approval-detail-body" 
                style={{ 
                    maxHeight: 'calc(100vh - 180px)', 
                    overflowY: 'auto',
                    overflowX: 'hidden'
                }}
            >
                {isLoading && <div className="approval-detail-loading">Đang tải chi tiết...</div>}

                {!isLoading && (
                    <>
                        <ApprovalDetailMeta requestData={requestData} />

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
                            <ApprovalPreviewBlock title="Trước thay đổi" record={requestData.preview?.before || null} />
                            <ApprovalPreviewBlock title="Sau thay đổi" record={requestData.preview?.after || null} />
                        </div>
                    </>
                )}
            </div>
        </Modal>
    );
};

export default ApprovalRequestDetailModal;
