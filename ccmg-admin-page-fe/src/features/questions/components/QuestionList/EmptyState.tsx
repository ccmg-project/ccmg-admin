import { Empty, Typography } from 'antd';

type EmptyStateProps = {
  message?: string;
};

const EmptyState = ({ message = 'Không có câu hỏi nào' }: EmptyStateProps) => (
  // AntD Empty gom icon, layout và trạng thái rỗng vào một component thống nhất.
  <div className="empty-state">
    <Empty
      image={Empty.PRESENTED_IMAGE_SIMPLE}
      description={<Typography.Text type="secondary">{message}</Typography.Text>}
    />
  </div>
);

export default EmptyState;
