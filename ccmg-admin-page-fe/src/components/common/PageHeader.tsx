import React from 'react';
import { Typography } from 'antd';

const { Title, Text } = Typography;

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
  <div 
    className={className} 
    style={{ 
      marginBottom: 24, 
      display: 'flex', 
      justifyContent: 'space-between', 
      alignItems: 'center', 
      flexWrap: 'wrap', 
      gap: 16 
    }}
  >
    <div className={infoClassName} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {/* Nội dung tùy biến giữ nguyên cấu trúc CSS đặc thù của từng trang khi cần. */}
      {content || (
        <>
          <Title level={2} style={{ margin: 0, fontWeight: 700 }}>{title}</Title>
          {description && <Text type="secondary" style={{ fontSize: 16 }}>{description}</Text>}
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
