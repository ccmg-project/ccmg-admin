import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from 'antd';

type RowActionButtonVariant = 'view' | 'edit' | 'delete' | 'move' | 'detail' | 'approve' | 'reject' | 'retry' | 'purple';

type RowActionButtonProps = {
  variant: RowActionButtonVariant;
  icon: React.ReactNode;
  title: string;
  disabled?: boolean;
  className?: string;
  onClick?: () => void;
};

type RowActionLinkProps = Omit<RowActionButtonProps, 'onClick' | 'disabled'> & {
  to: string;
};

// Nút thao tác trong từng dòng bảng/card dùng AntD Button và gom convention class `action-btn`.
const RowActionButton = ({
  variant,
  icon,
  title,
  disabled = false,
  className = '',
  onClick,
}: RowActionButtonProps) => (
  <Button
    type="text"
    className={['action-btn', variant, className].filter(Boolean).join(' ')}
    title={title}
    aria-label={title}
    disabled={disabled}
    icon={icon}
    onClick={onClick}
  />
);

// Link thao tác trong từng dòng, dùng cùng class với button để giữ giao diện nhất quán.
export const RowActionLink = ({
  variant,
  icon,
  title,
  className = '',
  to,
}: RowActionLinkProps) => (
  <Link
    to={to}
    className={['action-btn', variant, className].filter(Boolean).join(' ')}
    title={title}
  >
    {icon}
  </Link>
);

export default RowActionButton;
