// Card hiển thị 1 banner trong danh sách
import React from 'react';
import { FiCalendar, FiEdit2, FiTrash2, FiEye, FiArrowUp, FiArrowDown } from 'react-icons/fi';
import './BannerCard.css';

const BannerCard = ({ banner, onEdit, onDelete, onView, onToggle, onMoveUp, onMoveDown, isFirst, isLast }) => {
    return (
        <div className="banner-card">
            {/* Ảnh banner */}
            <div className="banner-image-container">
                <img src={banner.imageUrl} alt={banner.title} className="banner-image" />

                {/* Priority Badge */}
                <span className="banner-priority-badge" title="Độ ưu tiên hiển thị">
                    {banner.priority}
                </span>

                {/* Toggle Status */}
                <div className="status-badge-container" title={banner.isActive ? "Đang bật" : "Đang tắt"}>
                    <label className="toggle-switch-sm" onClick={(e) => e.stopPropagation()}>
                        <input
                            type="checkbox"
                            checked={banner.isActive}
                            onChange={() => onToggle(banner)}
                        />
                        <span className="slider"></span>
                    </label>
                </div>
            </div>

            {/* Nội dung */}
            <div className="banner-content">
                <h3 className="banner-title">{banner.title}</h3>
                <p className="banner-description">{banner.description}</p>

                <div className="banner-meta">
                    {/* Thời gian hiệu lực */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <span className="start-date">
                            <FiCalendar size={14} />
                            <span className="date-tag start">
                                {banner.startDate ? new Date(banner.startDate).toLocaleString('vi-VN') : '---'}
                            </span>
                            <span className="date-separator">-</span>
                            <span className="date-tag end">
                                {banner.endDate ? new Date(banner.endDate).toLocaleString('vi-VN') : '...'}
                            </span>
                        </span>
                    </div>

                    {/* Nút hành động */}
                    <div className="card-actions">
                        {/* Mobile Move Buttons */}
                        <div className="mobile-move-btns">
                            <button
                                className="action-btn move"
                                onClick={onMoveUp}
                                disabled={isFirst}
                                title="Lên trên"
                            >
                                <FiArrowUp size={16} />
                            </button>
                            <button
                                className="action-btn move"
                                onClick={onMoveDown}
                                disabled={isLast}
                                title="Xuống dưới"
                            >
                                <FiArrowDown size={16} />
                            </button>
                        </div>

                        <button className="action-btn view" onClick={() => onView(banner)} title="Xem chi tiết">
                            <FiEye size={16} />
                        </button>
                        <button className="action-btn edit" onClick={() => onEdit(banner)} title="Chỉnh sửa">
                            <FiEdit2 size={16} />
                        </button>
                        <button className="action-btn delete" onClick={() => onDelete(banner.id)} title="Xóa">
                            <FiTrash2 size={16} />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default BannerCard;
