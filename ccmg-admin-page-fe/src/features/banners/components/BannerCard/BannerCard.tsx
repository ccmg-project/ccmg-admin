import { CalendarOutlined, DeleteOutlined, DownOutlined, EditOutlined, EyeOutlined, UpOutlined } from '@ant-design/icons';
import { Card, Switch, Tooltip, Typography } from 'antd';
import RowActionButton from '../../../../components/common/RowActionButton';
import type { BannerItem } from '../../types';
import './BannerCard.css';

type BannerCardProps = {
  banner: BannerItem;
  onEdit: (banner: BannerItem) => void;
  onDelete: (id: string) => void;
  onView: (banner: BannerItem) => void;
  onToggle: (banner: BannerItem) => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  isFirst?: boolean;
  isLast?: boolean;
};

const formatDateTime = (value?: string | number | Date) => {
  // Hiển thị thời gian theo định dạng Việt Nam, fallback khi dữ liệu thiếu hoặc sai.
  if (!value) return '---';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '---';
  return date.toLocaleString('vi-VN');
};

const BannerCard = ({
  banner,
  onEdit,
  onDelete,
  onView,
  onToggle,
  onMoveUp,
  onMoveDown,
  isFirst = false,
  isLast = false,
}: BannerCardProps) => {
  const status = banner.status;
  const order = Number.isInteger(banner.order) ? Number(banner.order) : 0;

  return (
    <Card className="banner-card" styles={{ body: { padding: 0 } }}>
      <div className="banner-image-container">
        <img src={banner.imageUrl} alt={banner.title || 'Banner'} className="banner-image" />

        <Tooltip title="Độ ưu tiên hiển thị">
          <span className="banner-order-badge">{order}</span>
        </Tooltip>

        <Tooltip title={status === 'active' ? 'Đang bật' : 'Đang tắt'}>
          <div className="status-badge-container" onClick={(event) => event.stopPropagation()}>
            <Switch checked={status === 'active'} size="small" onChange={() => onToggle(banner)} />
          </div>
        </Tooltip>
      </div>

      <div className="banner-content">
        <Typography.Title level={3} className="banner-title">
          {banner.title || '---'}
        </Typography.Title>
        <Typography.Paragraph className="banner-description" ellipsis={{ rows: 2 }}>
          {banner.description || '---'}
        </Typography.Paragraph>
        <Typography.Text className="banner-description banner-position">
          Vị trí: {banner.position || 'HOME'}
        </Typography.Text>

        <div className="banner-meta">
          <div className="banner-date-range">
            <span className="start-date">
              <CalendarOutlined />
              <span className="date-tag start">{formatDateTime(banner.startDate)}</span>
              <span className="date-separator">-</span>
              <span className="date-tag end">{formatDateTime(banner.endDate)}</span>
            </span>
          </div>

          <div className="card-actions">
            <div className="mobile-move-btns">
              <RowActionButton
                variant="move"
                icon={<UpOutlined />}
                title="Lên trên"
                onClick={onMoveUp}
                disabled={isFirst || !onMoveUp}
              />
              <RowActionButton
                variant="move"
                icon={<DownOutlined />}
                title="Xuống dưới"
                onClick={onMoveDown}
                disabled={isLast || !onMoveDown}
              />
            </div>

            <RowActionButton variant="view" icon={<EyeOutlined />} title="Xem chi tiết" onClick={() => onView(banner)} />
            <RowActionButton variant="edit" icon={<EditOutlined />} title="Chỉnh sửa" onClick={() => onEdit(banner)} />
            <RowActionButton variant="delete" icon={<DeleteOutlined />} title="Xóa" onClick={() => onDelete(banner.id)} />
          </div>
        </div>
      </div>
    </Card>
  );
};

export default BannerCard;
