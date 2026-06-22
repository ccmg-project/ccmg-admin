import React from 'react';
import { Link } from 'react-router-dom';
import { Button, Tooltip } from 'antd';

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

// Nút thao tác trong từng dòng bảng/card dùng AntD Button và Tooltip để đồng bộ UI
const RowActionButton = ({
  variant,
  icon,
  title,
  disabled = false,
  className = '',
  onClick,
}: RowActionButtonProps) => (
  <Tooltip title={title}>
    <Button
      type="text"
      danger={variant === 'delete' || variant === 'reject'}
      className={className}
      disabled={disabled}
      icon={icon}
      onClick={onClick}
    />
  </Tooltip>
);

// Link thao tác trong từng dòng, dùng Button bọc trong Link để giữ padding và hover effects của Antd
export const RowActionLink = ({
  variant,
  icon,
  title,
  className = '',
  to,
}: RowActionLinkProps) => (
  <Tooltip title={title}>
    <Link to={to} className={className}>
      <Button
        type="text"
        danger={variant === 'delete'}
        icon={icon}
      />
    </Link>
  </Tooltip>
);

export default RowActionButton;
