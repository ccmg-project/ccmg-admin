import { CalendarOutlined, DownOutlined, EditOutlined, EyeOutlined, UpOutlined, DeleteOutlined } from '@ant-design/icons';
import { Card, Switch, Tooltip, Typography } from 'antd';
import RowActionButton from '../../../../components/common/RowActionButton';
import type { VideoAdItem } from '../../types';
import '../../../banners/components/BannerCard/BannerCard.css';
import './VideoAdCard.css';

type VideoAdCardProps = {
  videoAd: VideoAdItem;
  onEdit: (videoAd: VideoAdItem) => void;
  onDelete: (id: string) => void;
  onView: (videoAd: VideoAdItem) => void;
  onToggle: (videoAd: VideoAdItem) => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  isFirst?: boolean;
  isLast?: boolean;
};

const formatDateTime = (value?: string | number | Date) => {
  // Hiển thị ngày theo locale Việt Nam, fallback rõ ràng khi chưa cấu hình thời gian.
  if (!value) return '---';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '---';
  return date.toLocaleString('vi-VN');
};

const VideoAdCard = ({
  videoAd,
  onEdit,
  onDelete,
  onView,
  onToggle,
  onMoveUp,
  onMoveDown,
  isFirst = false,
  isLast = false,
}: VideoAdCardProps) => {
  const status = videoAd.status;
  const order = Number.isInteger(videoAd.order) ? Number(videoAd.order) : 0;

  return (
    <Card className="banner-card video-ad-card" styles={{ body: { padding: 0 } }}>
      <div className="banner-image-container">
        <video
          className="banner-image video-ad-media"
          src={videoAd.videoUrl}
          preload="metadata"
          muted
          playsInline
        />

        <Tooltip title="Độ ưu tiên hiển thị">
          <span className="banner-order-badge">{order}</span>
        </Tooltip>

        <Tooltip title={status === 'active' ? 'Đang bật' : 'Đang tắt'}>
          <div className="status-badge-container" onClick={(event) => event.stopPropagation()}>
            <Switch checked={status === 'active'} size="small" onChange={() => onToggle(videoAd)} />
          </div>
        </Tooltip>
      </div>

      <div className="banner-content">
        <Typography.Title level={3} className="banner-title">
          {videoAd.title || '---'}
        </Typography.Title>
        <Typography.Paragraph className="banner-description" ellipsis={{ rows: 2 }}>
          {videoAd.description || '---'}
        </Typography.Paragraph>
        <Typography.Text className="banner-description video-ad-position">
          Vị trí: {videoAd.position || 'HOME'}
        </Typography.Text>

        <div className="banner-meta">
          <div className="video-ad-date-range">
            <span className="start-date">
              <CalendarOutlined />
              <span className="date-tag start">{formatDateTime(videoAd.startDate)}</span>
              <span className="date-separator">-</span>
              <span className="date-tag end">{formatDateTime(videoAd.endDate)}</span>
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

            <RowActionButton variant="view" icon={<EyeOutlined />} title="Xem chi tiết" onClick={() => onView(videoAd)} />
            <RowActionButton variant="edit" icon={<EditOutlined />} title="Chỉnh sửa" onClick={() => onEdit(videoAd)} />
            <RowActionButton variant="delete" icon={<DeleteOutlined />} title="Xóa" onClick={() => onDelete(videoAd.id)} />
          </div>
        </div>
      </div>
    </Card>
  );
};

export default VideoAdCard;
