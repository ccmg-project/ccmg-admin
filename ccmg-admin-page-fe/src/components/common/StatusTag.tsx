import React from 'react';
import { Tag, type TagProps } from 'antd';

type StatusTone = 'success' | 'processing' | 'warning' | 'error' | 'default';

type StatusTagProps = Omit<TagProps, 'color'> & {
  status?: string | boolean | null;
  label?: React.ReactNode;
  color?: TagProps['color'];
};

const STATUS_TONE_BY_VALUE: Record<string, StatusTone> = {
  active: 'success',
  enabled: 'success',
  completed: 'success',
  applied: 'success',
  approved: 'success',
  pending: 'processing',
  running: 'processing',
  queued: 'processing',
  inactive: 'default',
  disabled: 'default',
  outdate: 'warning',
  outdated: 'warning',
  warning: 'warning',
  failed: 'error',
  rejected: 'error',
  error: 'error',
};

const STATUS_LABEL_BY_VALUE: Record<string, string> = {
  active: 'Active',
  inactive: 'Inactive',
  enabled: 'Đang bật',
  disabled: 'Đang tắt',
  completed: 'Hoàn tất',
  pending: 'Đang chờ',
  running: 'Đang xử lý',
  queued: 'Đang xếp hàng',
  failed: 'Thất bại',
  approved: 'Đã duyệt',
  rejected: 'Từ chối',
  applied: 'Đã áp dụng',
  outdate: 'OutDate',
  outdated: 'Quá hạn',
};

const normalizeStatusValue = (status: StatusTagProps['status']) => {
  if (typeof status === 'boolean') return status ? 'active' : 'inactive';
  return String(status || '').trim().toLowerCase();
};

// Nhãn trạng thái dùng chung để các bảng/card không tự định nghĩa màu và text lặp lại.
const StatusTag = ({
  status,
  label,
  color,
  children,
  ...tagProps
}: StatusTagProps) => {
  const normalizedStatus = normalizeStatusValue(status);
  const fallbackLabel = STATUS_LABEL_BY_VALUE[normalizedStatus] || String(status ?? '').trim() || '--';
  const statusColor = color || STATUS_TONE_BY_VALUE[normalizedStatus] || 'default';

  return (
    <Tag {...tagProps} color={statusColor}>
      {label || children || fallbackLabel}
    </Tag>
  );
};

export default StatusTag;
