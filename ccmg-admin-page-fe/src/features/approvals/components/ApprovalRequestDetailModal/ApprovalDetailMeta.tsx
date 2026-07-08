import React from 'react';
import type { ApprovalDetailRequest } from './types';
import { MODULE_LABELS, OPERATION_LABELS, STATUS_LABELS } from './approval-format.util';

type ApprovalDetailMetaProps = {
    requestData: ApprovalDetailRequest;
};

/**
 * Hiển thị khối meta (thông tin cơ bản) của một yêu cầu duyệt.
 */
const ApprovalDetailMeta = ({ requestData }: ApprovalDetailMetaProps) => {
    const summary = requestData.summary || '--';
    const targetLabel = requestData.targetLabel || '--';
    const rollback = requestData.rollback || {};
    
    const reviewedBy = requestData.review?.reviewedBy?.displayName 
        || requestData.review?.reviewedBy?.username 
        || '--';
        
    const reviewedAt = requestData.review?.reviewedAt
        ? new Date(requestData.review.reviewedAt).toLocaleString('vi-VN')
        : '--';

    return (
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
    );
};

export default ApprovalDetailMeta;
