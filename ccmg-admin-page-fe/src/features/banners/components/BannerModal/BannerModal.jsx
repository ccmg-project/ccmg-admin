// Modal thêm/sửa banner quảng cáo
import React, { useState, useEffect } from 'react';
import { FiX } from 'react-icons/fi';
import './BannerModal.css';

const BannerModal = ({ banner, onClose, onSubmit }) => {
    const [formData, setFormData] = useState({
        title: '',
        description: '',
        imageUrl: 'https://images.unsplash.com/photo-1557804506-669a67965ba0?ixlib=rb-1.2.1&auto=format&fit=crop&w=1350&q=80',
        status: 'active',
        startDate: new Date().toISOString().split('T')[0],
        endDate: ''
    });

    // Load dữ liệu khi mở modal
    useEffect(() => {
        if (banner) {
            setFormData(banner);
        }
    }, [banner]);

    // Xử lý thay đổi input
    const handleInputChange = (e) => {
        const { name, value, type, checked } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: type === 'checkbox'
                ? (checked ? 'active' : 'inactive')
                : value
        }));
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        onSubmit(formData);
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h3>{banner ? 'Chỉnh Sửa Banner' : 'Thêm Banner Mới'}</h3>
                    <button className="close-btn" onClick={onClose}>
                        <FiX />
                    </button>
                </div>
                <form onSubmit={handleSubmit}>
                    <div className="modal-body">
                        {/* Tiêu đề */}
                        <div className="form-group">
                            <label>Tiêu đề</label>
                            <input
                                type="text"
                                name="title"
                                value={formData.title}
                                onChange={handleInputChange}
                                required
                                placeholder="Nhập tiêu đề chiến dịch"
                            />
                        </div>

                        {/* Mô tả */}
                        <div className="form-group">
                            <label>Mô tả</label>
                            <textarea
                                name="description"
                                value={formData.description}
                                onChange={handleInputChange}
                                rows="3"
                                placeholder="Mô tả ngắn gọn về chiến dịch..."
                            />
                        </div>

                        {/* Thời gian */}
                        <div className="form-row">
                            <div className="form-group">
                                <label>Ngày bắt đầu</label>
                                <input
                                    type="date"
                                    name="startDate"
                                    value={formData.startDate}
                                    onChange={handleInputChange}
                                />
                            </div>
                            <div className="form-group">
                                <label>Ngày kết thúc</label>
                                <input
                                    type="date"
                                    name="endDate"
                                    value={formData.endDate}
                                    onChange={handleInputChange}
                                />
                            </div>
                        </div>

                        {/* Trạng thái */}
                        <div className="form-group">
                            <label>Trạng thái</label>
                            <div className="toggle-label">
                                <label className="toggle-switch">
                                    <input
                                        type="checkbox"
                                        name="status"
                                        checked={formData.status === 'active'}
                                        onChange={handleInputChange}
                                    />
                                    <span className="toggle-slider"></span>
                                </label>
                                <span className="toggle-status-text">
                                    {formData.status === 'active' ? 'Đang hoạt động' : 'Ngừng hoạt động'}
                                </span>
                            </div>
                        </div>

                        {/* Link ảnh */}
                        <div className="form-group">
                            <label>Link hình ảnh</label>
                            <input
                                type="url"
                                name="imageUrl"
                                value={formData.imageUrl}
                                onChange={handleInputChange}
                                placeholder="https://..."
                            />
                            {formData.imageUrl && (
                                <img src={formData.imageUrl} alt="Preview" className="preview-image"
                                    onError={(e) => { e.target.onerror = null; e.target.src = 'https://via.placeholder.com/400x200?text=Invalid+Image'; }}
                                />
                            )}
                        </div>
                    </div>

                    <div className="modal-footer">
                        <button type="button" className="btn-cancel" onClick={onClose}>Hủy</button>
                        <button type="submit" className="btn-save">
                            {banner ? 'Lưu Thay Đổi' : 'Tạo Banner'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default BannerModal;
