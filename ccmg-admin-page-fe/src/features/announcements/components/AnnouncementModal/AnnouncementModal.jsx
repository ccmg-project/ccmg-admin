// Modal thêm/sửa thông báo
import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';

import { FiX, FiUpload, FiCalendar, FiLink, FiType } from 'react-icons/fi';
import { ANNOUNCEMENT_TYPES } from '../../constants';
import './AnnouncementModal.css';

const AnnouncementModal = ({ isOpen, onClose, onSubmit, initialData, isViewMode = false }) => {
    const [formData, setFormData] = useState({
        title: '',
        coverUrl: '',
        targetUrl: '',
        isActive: true,
        startDate: '',
        endDate: '',
        type: '',
        isForever: false,
    });

    // Khi mở modal thì load dữ liệu
    useEffect(() => {
        if (initialData) {
            setFormData({
                ...initialData,
                startDate: initialData.startDate ? initialData.startDate.slice(0, 16) : '',
                endDate: initialData.endDate ? initialData.endDate.slice(0, 16) : '',
                type: initialData.type || '',
                isForever: !initialData.endDate,
            });
        } else {
            setFormData({
                title: '',
                coverUrl: '',
                targetUrl: '',
                isActive: true,
                startDate: '',
                endDate: '',
                type: '',
                isForever: false,
            });
        }
    }, [initialData, isOpen]);

    // Xử lý thay đổi input
    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;

        if (name === 'isForever') {
            setFormData(prev => ({
                ...prev,
                isForever: checked,
                endDate: checked ? '' : prev.endDate
            }));
        } else {
            setFormData(prev => ({
                ...prev,
                [name]: type === 'checkbox' ? checked : value
            }));
        }
    };

    // Validate và submit
    const handleSubmit = (e) => {
        e.preventDefault();

        if (!formData.type) {
            toast.warning('Vui lòng chọn loại thông báo!');
            return;
        }
        if (!formData.startDate) {
            toast.warning('Vui lòng chọn ngày bắt đầu!');
            return;
        }

        if (!formData.isForever && formData.endDate) {
            const start = new Date(formData.startDate);
            const end = new Date(formData.endDate);
            if (start > end) {
                toast.warning('Ngày kết thúc phải sau ngày bắt đầu!');
                return;
            }
        }

        const submissionData = {
            ...formData,
            endDate: formData.isForever ? null : formData.endDate,
            priority: initialData?.priority || 1,
        };

        onSubmit(submissionData);
        onClose();
    };

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content announcement-modal" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h2>
                        {isViewMode ? 'Chi Tiết Thông Báo' : (initialData ? 'Chỉnh Sửa Thông Báo' : 'Thêm Thông Báo Mới')}
                    </h2>
                    <button className="close-btn" onClick={onClose}>
                        <FiX />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="modal-form-layout">
                    <div className="modal-body">
                        <fieldset disabled={isViewMode} style={{ border: 'none', padding: 0, margin: 0, width: '100%' }}>
                            <div className="form-grid">
                                {/* Tiêu đề */}
                                <div className="form-group full-width">
                                    <label>Tiêu đề thông báo <span className="required">*</span></label>
                                    <div className="input-wrapper">
                                        <FiType className="input-icon" />
                                        <input
                                            type="text"
                                            name="title"
                                            value={formData.title}
                                            onChange={handleChange}
                                            placeholder="Nhập tiêu đề thông báo..."
                                            required
                                        />
                                    </div>
                                </div>

                                {/* Loại thông báo */}
                                <div className="form-group">
                                    <label>Loại thông báo <span className="required">*</span></label>
                                    <select
                                        name="type"
                                        value={formData.type}
                                        onChange={handleChange}
                                        required
                                        className={!formData.type ? 'placeholder-select' : ''}
                                    >
                                        <option value="" disabled>-- Chọn loại thông báo --</option>
                                        <option value={ANNOUNCEMENT_TYPES.NEWS}>Tin tức</option>
                                        <option value={ANNOUNCEMENT_TYPES.EXAM}>Lịch thi</option>
                                        <option value={ANNOUNCEMENT_TYPES.SYSTEM}>Hệ thống</option>
                                    </select>
                                </div>


                                {/* URL chi tiết */}
                                <div className="form-group full-width">
                                    <label>Đường dẫn chi tiết (Target URL) <span className="required">*</span></label>
                                    <div className="input-wrapper">
                                        <FiLink className="input-icon" />
                                        <input
                                            type="url"
                                            name="targetUrl"
                                            value={formData.targetUrl}
                                            onChange={handleChange}
                                            placeholder="Link bài viết..."
                                            required
                                        />
                                    </div>
                                </div>

                                {/* Thời gian hiển thị */}
                                <div className="form-group full-width">
                                    <label>Thời gian hiển thị <span className="required">*</span></label>
                                    <div className="date-group-row">
                                        <div className="date-input-container">
                                            <label className="sub-label">Từ ngày</label>
                                            <div className="input-wrapper">
                                                <input
                                                    type="datetime-local"
                                                    name="startDate"
                                                    value={formData.startDate}
                                                    onChange={handleChange}
                                                    required
                                                />
                                            </div>
                                        </div>

                                        <div className={`date-input-container ${formData.isForever ? 'disabled' : ''}`}>
                                            <label className="sub-label">Đến ngày</label>
                                            <div className="input-wrapper">
                                                <input
                                                    type="datetime-local"
                                                    name="endDate"
                                                    value={formData.endDate}
                                                    onChange={handleChange}
                                                    disabled={formData.isForever}
                                                    required={!formData.isForever}
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {/* Toggle hiển thị vĩnh viễn */}
                                    <div className="forever-toggle-row">
                                        <label className="checkbox-container">
                                            <input
                                                type="checkbox"
                                                name="isForever"
                                                checked={formData.isForever}
                                                onChange={handleChange}
                                            />
                                            <span className="checkmark"></span>
                                            <span className="checkbox-label">Hiển thị vĩnh viễn (Không có ngày kết thúc)</span>
                                        </label>
                                    </div>
                                </div>

                                {/* Trạng thái hoạt động */}
                                <div className="form-group full-width">
                                    <label>Trạng thái hoạt động</label>
                                    <div className="status-control-panel">
                                        <div className="status-option">
                                            <label className="toggle-switch">
                                                <input
                                                    type="checkbox"
                                                    name="isActive"
                                                    checked={formData.isActive}
                                                    onChange={handleChange}
                                                />
                                                <span className="modal-toggle-slider"></span>
                                            </label>
                                            <span className={`status-text ${formData.isActive ? 'active' : ''}`}>
                                                {formData.isActive ? 'Đang hoạt động' : 'Tạm ẩn'}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </fieldset>
                    </div>

                    {!isViewMode && (
                        <div className="modal-footer">
                            <button type="button" className="btn-secondary" onClick={onClose}>Hủy bỏ</button>
                            <button type="submit" className="btn-primary">
                                {initialData ? 'Cập nhật' : 'Tạo thông báo'}
                            </button>
                        </div>
                    )}
                </form>
            </div >
        </div >
    );
};

export default AnnouncementModal;
