import React from 'react';
import { Link } from 'react-router-dom';

type PageActionButtonProps = {
  children?: React.ReactNode;
  icon?: React.ReactNode;
  title?: string;
  className?: string;
  disabled?: boolean;
  isLoading?: boolean;
  onClick?: () => void;
};

type PageActionLinkProps = Omit<PageActionButtonProps, 'disabled' | 'isLoading' | 'onClick'> & {
  to: string;
};

const joinClassNames = (...classNames: Array<string | false | undefined>) => (
  classNames.filter(Boolean).join(' ')
);

// Nút action chung ở header, giữ class CSS hiện hữu để các trang không bị đổi giao diện.
const PageActionButton = ({
  children,
  icon,
  title,
  className = '',
  disabled = false,
  isLoading = false,
  onClick,
}: PageActionButtonProps) => (
  <button
    type="button"
    className={joinClassNames(className, isLoading && 'spinning')}
    title={title}
    disabled={disabled || isLoading}
    onClick={onClick}
  >
    {icon}
    {children}
  </button>
);

export const PageRefreshButton = (props: Omit<PageActionButtonProps, 'className'> & { className?: string }) => (
  <PageActionButton
    {...props}
    className={joinClassNames('refresh-btn', props.className)}
  />
);

export const PageAddButton = (props: Omit<PageActionButtonProps, 'className'> & { className?: string }) => (
  <PageActionButton
    {...props}
    className={joinClassNames('add-btn', props.className)}
  />
);

// Link action chung ở header, dùng cho các CTA điều hướng nhưng vẫn giữ style như button.
export const PageActionLink = ({
  children,
  icon,
  title,
  className = '',
  to,
}: PageActionLinkProps) => (
  <Link to={to} className={className} title={title}>
    {icon}
    {children}
  </Link>
);

export const PageAddLink = (props: Omit<PageActionLinkProps, 'className'> & { className?: string }) => (
  <PageActionLink
    {...props}
    className={joinClassNames('add-btn', props.className)}
  />
);

export default PageActionButton;
