import React from 'react';

type PageHeaderProps = {
  title?: React.ReactNode;
  description?: React.ReactNode;
  content?: React.ReactNode;
  search?: React.ReactNode;
  summary?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
  infoClassName?: string;
  actionsClassName?: string;
};

// Header dùng chung cho các trang danh sách, giữ slot linh hoạt để không ép layout từng module.
const PageHeader = ({
  title,
  description,
  content,
  search,
  summary,
  actions,
  className = '',
  infoClassName = 'header-info',
  actionsClassName = 'header-actions',
}: PageHeaderProps) => (
  <div className={className}>
    <div className={infoClassName}>
      {/* Nội dung tùy biến giữ nguyên cấu trúc CSS đặc thù của từng trang khi cần. */}
      {content || (
        <>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </>
      )}
      {search}
      {summary}
    </div>

    {actions && (
      <div className={actionsClassName}>
        {actions}
      </div>
    )}
  </div>
);

export default PageHeader;
