import type {
  ApprovalBatchStatus,
  ApprovalOperation,
  ApprovalRequestStatus,
  ApprovalViewMode,
} from './types';

export const APPROVAL_VIEW_OPTIONS: Array<{
  value: ApprovalViewMode;
  label: string;
}> = [
  { value: 'batch', label: 'Theo lô import' },
  { value: 'request', label: 'Theo request' },
];

export const REQUEST_STATUS_OPTIONS: Array<{
  value: ApprovalRequestStatus;
  label: string;
}> = [
  { value: 'PENDING', label: 'Chờ duyệt' },
  { value: 'FAILED', label: 'Thất bại' },
  { value: 'APPROVED', label: 'Đã duyệt' },
  { value: 'APPLIED', label: 'Đã áp dụng' },
  { value: 'REJECTED', label: 'Đã từ chối' },
];

export const BATCH_STATUS_OPTIONS: Array<{
  value: ApprovalBatchStatus;
  label: string;
}> = [
  { value: '', label: 'Tất cả lô' },
  { value: 'PENDING_ALL', label: 'Chờ duyệt toàn bộ' },
  { value: 'PENDING_PARTIAL', label: 'Chờ duyệt một phần' },
  { value: 'APPLIED_ALL', label: 'Đã áp dụng hết' },
  { value: 'REJECTED_ALL', label: 'Đã từ chối hết' },
  { value: 'PARTIAL_DONE', label: 'Đã xử lý một phần' },
];

export const MODULE_OPTIONS = [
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

export const REQUEST_STATUS_LABELS: Record<ApprovalRequestStatus, string> = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  APPLIED: 'Đã áp dụng',
  FAILED: 'Thất bại',
  REJECTED: 'Đã từ chối',
};

export const BATCH_STATUS_LABELS: Record<Exclude<ApprovalBatchStatus, ''>, string> = {
  PENDING_ALL: 'Chờ duyệt toàn bộ',
  PENDING_PARTIAL: 'Chờ duyệt một phần',
  APPLIED_ALL: 'Đã áp dụng hết',
  REJECTED_ALL: 'Đã từ chối hết',
  PARTIAL_DONE: 'Đã xử lý một phần',
};

export const OPERATION_LABELS: Record<ApprovalOperation, string> = {
  CREATE: 'Tạo mới',
  UPDATE: 'Cập nhật',
  DELETE: 'Xóa',
};

export const MODULE_LABELS: Record<string, string> = Object.fromEntries(
  MODULE_OPTIONS.filter((item) => item.value).map((item) => [item.value, item.label]),
) as Record<string, string>;

export const ACTION_MODE_OPTIONS = [
  {
    value: 'best_effort',
    label: 'Tiếp tục với request hợp lệ',
  },
  {
    value: 'strict',
    label: 'Dừng khi có request lỗi',
  },
] as const;

export const getRequestStatusLabel = (status?: string) =>
  REQUEST_STATUS_LABELS[status as ApprovalRequestStatus] || status || '--';

export const getBatchStatusLabel = (status?: string) =>
  BATCH_STATUS_LABELS[status as Exclude<ApprovalBatchStatus, ''>] || status || '--';

export const getOperationLabel = (operation?: string) =>
  OPERATION_LABELS[operation as ApprovalOperation] || operation || '--';

export const getModuleLabel = (moduleName?: string) =>
  MODULE_LABELS[moduleName || ''] || moduleName || '--';
