// Modal xem/chỉnh sửa thông tin người dùng
import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { FiX, FiUser, FiMail, FiPhone, FiCalendar, FiCheckCircle } from 'react-icons/fi';
import './UserModal.css';

const UserModal = ({ isOpen, onClose, onSubmit, initialData, isViewMode = false }) => {
    // State form data
    const [formData, setFormData] = useState({
        userName: '',
        name: '',
        email: '',
        phone: '',
        bod: '',
        gender: 'Khác',
        isActive: true,
    });

    // Populate form khi mở modal
    useEffect(() => {
        if (initialData) {
            let formattedDate = '';
            if (initialData.bod) {
                const date = new Date(initialData.bod);
                if (!isNaN(date)) {
                    formattedDate = date.toISOString().split('T')[0];
                }
            } else if (initialData.dob) {
            }

            setFormData({
                ...initialData,
                userName: initialData.userName || initialData.name || '',
                email: initialData.email || '',
                phone: initialData.phone || '',
                bod: formattedDate,
                gender: initialData.gender || 'Khác',
                isActive: initialData.isActive !== false,
            });
        }
    }, [initialData, isOpen]);

    // Handler thay đổi input
    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: type === 'checkbox' ? checked : value
        }));
    };

    // Submit form
    const handleSubmit = (e) => {
        e.preventDefault();

        if (!formData.userName.trim()) {
            toast.warning('Vui lòng nhập tên người dùng!');
            return;
        }

        const submissionData = {
            ...formData,
            name: formData.userName,
        };

        onSubmit(submissionData);
    };

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content user-modal" onClick={e => e.stopPropagation()}>
                {/* Header */}
                <div className="modal-header">
                    <h2>{isViewMode ? 'Chi Tiết Người Dùng' : (initialData ? 'Chỉnh Sửa Người Dùng' : 'Thêm Người Dùng Mới')}</h2>
                    <button className="close-btn" onClick={onClose}>
                        <FiX />
                    </button>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="modal-body">
                        <div className="form-grid">
                            {/* Họ và tên */}
                            <div className="form-group full-width">
                                <label>Họ và tên <span className="required">*</span></label>
                                <div className="input-wrapper">
                                    <FiUser className="input-icon" />
                                    <input
                                        type="text"
                                        name="userName"
                                        value={formData.userName}
                                        onChange={handleChange}
                                        placeholder="Nhập họ và tên..."
                                        required
                                        disabled={isViewMode}
                                    />
                                </div>
                            </div>

                            {/* Email */}
                            <div className="form-group">
                                <label>Email</label>
                                <div className="input-wrapper">
                                    <FiMail className="input-icon" />
                                    <input
                                        type="email"
                                        name="email"
                                        value={formData.email}
                                        onChange={handleChange}
                                        placeholder="example@email.com"
                                        disabled={isViewMode}
                                    />
                                </div>
                            </div>

                            {/* Số điện thoại */}
                            <div className="form-group">
                                <label>Số điện thoại</label>
                                <div className="input-wrapper">
                                    <FiPhone className="input-icon" />
                                    <input
                                        type="tel"
                                        name="phone"
                                        value={formData.phone}
                                        onChange={handleChange}
                                        placeholder="0xxxxxxxxx"
                                        disabled={isViewMode}
                                    />
                                </div>
                            </div>

                            {/* Giới tính */}
                            <div className="form-group">
                                <label>Giới tính</label>
                                <div className="input-wrapper">
                                    <select
                                        name="gender"
                                        value={formData.gender}
                                        onChange={handleChange}
                                        style={{ paddingLeft: '1rem' }}
                                        disabled={isViewMode}
                                    >
                                        <option value="Nam">Nam</option>
                                        <option value="Nữ">Nữ</option>
                                        <option value="Khác">Khác</option>
                                    </select>
                                </div>
                            </div>

                            {/* Ngày sinh */}
                            <div className="form-group">
                                <label>Ngày sinh</label>
                                <div className="input-wrapper">
                                    <FiCalendar className="input-icon" />
                                    <input
                                        type="date"
                                        name="bod"
                                        value={formData.bod}
                                        onChange={handleChange}
                                        disabled={isViewMode}
                                    />
                                </div>
                            </div>

                            {/* Trạng thái tài khoản */}
                            <div className="form-group full-width">
                                <label>Trạng thái tài khoản</label>
                                <div className="status-control-panel">
                                    <div className="status-option">
                                        <label className="toggle-switch">
                                            <input
                                                type="checkbox"
                                                name="isActive"
                                                checked={formData.isActive}
                                                onChange={handleChange}
                                                disabled={isViewMode}
                                            />
                                            <span className="modal-toggle-slider"></span>
                                        </label>
                                        <span className={`status-text ${formData.isActive ? 'active' : ''}`}>
                                            {formData.isActive ? 'Đang hoạt động' : 'Đã khóa'}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Footer buttons - chỉ hiện khi không phải view mode */}
                    {!isViewMode && (
                        <div className="modal-footer">
                            <button type="button" className="btn-secondary" onClick={onClose}>Hủy bỏ</button>
                            <button type="submit" className="btn-primary">
                                Lưu thay đổi
                            </button>
                        </div>
                    )}
                </form>
            </div >
        </div >
    );
};

export default UserModal;
