import type { ApprovalActionState, ApprovalRequestItem } from './types';

export const formatDateTime = (value?: string | number | Date) => {
  if (!value) return '--';

  try {
    return new Date(value).toLocaleString('vi-VN');
  } catch {
    return '--';
  }
};

export const buildTargetLabel = (item?: ApprovalRequestItem) => {
  if (item?.targetLabel) return item.targetLabel;
  if (['question', 'exam', 'topic', 'lesson'].includes(item?.module || '')) {
    return `${item?.category || '--'} / ${item?.targetId || 'CREATE'}`;
  }
  if (['banner', 'video_ad'].includes(item?.module || '')) {
    return item?.targetId || 'CREATE';
  }
  return item?.targetId || 'CREATE';
};

export const getActionState = (item: ApprovalRequestItem): ApprovalActionState => {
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

export const getStatusTagColor = (status?: string) => {
  if (status === 'PENDING' || status === 'PENDING_ALL' || status === 'PENDING_PARTIAL') return 'processing';
  if (status === 'APPLIED' || status === 'APPLIED_ALL') return 'success';
  if (status === 'FAILED') return 'error';
  if (status === 'REJECTED' || status === 'REJECTED_ALL') return 'default';
  if (status === 'APPROVED' || status === 'PARTIAL_DONE') return 'warning';
  return 'default';
};
