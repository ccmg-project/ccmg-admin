// Card hiển thị 1 banner trong danh sách
import React from 'react';
import { FiCalendar, FiEdit2, FiTrash2 } from 'react-icons/fi';
import './BannerCard.css';

const BannerCard = ({ banner, onEdit, onDelete }) => {
    return (
        <div className="banner-card">
            {/* Ảnh banner */}
            <div className="banner-image-container">
                <img src={banner.imageUrl} alt={banner.title} className="banner-image" />
                <span className={`status-badge ${banner.status}`}>
                    {banner.status === 'active' ? 'Hoạt động' : 'Ngừng hoạt động'}
                </span>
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
                            {banner.startDate} - {banner.endDate || '...'}
                        </span>
                    </div>

                    {/* Nút hành động */}
                    <div className="card-actions">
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
