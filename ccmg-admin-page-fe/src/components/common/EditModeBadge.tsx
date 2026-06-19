import { EditOutlined } from '@ant-design/icons';
import { Tag } from 'antd';
import './EditModeBadge.css';

type EditModeBadgeProps = {
  label?: string;
  className?: string;
};

const EditModeBadge = ({ label = 'Đang chỉnh sửa', className = '' }: EditModeBadgeProps) => (
  // Tag của AntD giúp badge đồng bộ kích thước, màu sắc và trạng thái icon trong toàn hệ thống.
  <Tag color="warning" icon={<EditOutlined />} className={`edit-mode-badge ${className}`.trim()}>
    {label}
  </Tag>
);

export default EditModeBadge;
