// Card hiển thị 1 video ads trong danh sách
import React from 'react';
import { FiCalendar, FiEdit2, FiTrash2, FiEye, FiArrowUp, FiArrowDown } from 'react-icons/fi';
import RowActionButton from '../../../../components/common/RowActionButton';
import '../../../banners/components/BannerCard/BannerCard.css';
import './VideoAdCard.css';

const VideoAdCard = ({ videoAd, onEdit, onDelete, onView, onToggle, onMoveUp, onMoveDown, isFirst, isLast }) => {
    const status = videoAd.status;
    const order = Number.isInteger(videoAd.order) ? videoAd.order : 0;
    return (
        <div className="banner-card">
            {/* Xem trước video */}
            <div className="banner-image-container">
                <video
                    className="banner-image video-ad-media"
                    src={videoAd.videoUrl}
                    preload="metadata"
                    muted
                    playsInline
                />

                {/* Độ ưu tiên */}
                <span className="banner-order-badge" title="Độ ưu tiên hiển thị">
                    {order}
                </span>

                {/* Trạng thái */}
                <div className="status-badge-container" title={status === 'active' ? 'Đang bật' : 'Đang tắt'}>
                    <label className="toggle-switch-sm" onClick={(e) => e.stopPropagation()}>
                        <input
                            type="checkbox"
                            checked={status === 'active'}
                            onChange={() => onToggle(videoAd)}
                        />
                        <span className="slider"></span>
                    </label>
                </div>
            </div>

            {/* Nội dung */}
            <div className="banner-content">
                <h3 className="banner-title">{videoAd.title}</h3>
                <p className="banner-description">{videoAd.description}</p>
                <p className="banner-description" style={{ marginTop: '6px', fontSize: '12px', opacity: 0.75 }}>
                    Vị trí: {videoAd.position || 'HOME'}
                </p>

                <div className="banner-meta">
                    {/* Thời gian hiệu lực */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <span className="start-date">
                            <FiCalendar size={14} />
                            <span className="date-tag start">
                                {videoAd.startDate ? new Date(videoAd.startDate).toLocaleString('vi-VN') : '---'}
                            </span>
                            <span className="date-separator">-</span>
                            <span className="date-tag end">
                                {videoAd.endDate ? new Date(videoAd.endDate).toLocaleString('vi-VN') : '...'}
                            </span>
                        </span>
                    </div>

                    {/* Nút hành động */}
                    <div className="card-actions">
                        {/* Nút di chuyển (mobile) */}
                        <div className="mobile-move-btns">
                            <RowActionButton
                                variant="move"
                                icon={<FiArrowUp size={16} />}
                                title="Lên trên"
                                onClick={onMoveUp}
                                disabled={isFirst}
                            />
                            <RowActionButton
                                variant="move"
                                icon={<FiArrowDown size={16} />}
                                title="Xuống dưới"
                                onClick={onMoveDown}
                                disabled={isLast}
                            />
                        </div>

                        <RowActionButton variant="view" icon={<FiEye size={16} />} title="Xem chi tiết" onClick={() => onView(videoAd)} />
                        <RowActionButton variant="edit" icon={<FiEdit2 size={16} />} title="Chỉnh sửa" onClick={() => onEdit(videoAd)} />
                        <RowActionButton variant="delete" icon={<FiTrash2 size={16} />} title="Xóa" onClick={() => onDelete(videoAd.id)} />
                    </div>
                </div>
            </div>
        </div>
    );
};

export default VideoAdCard;
