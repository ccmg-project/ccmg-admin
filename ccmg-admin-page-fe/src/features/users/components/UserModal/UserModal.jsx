// Modal xem và chỉnh sửa thông tin người dùng
import React, { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { FiCalendar, FiMail, FiPhone, FiUser, FiX } from 'react-icons/fi';
import './UserModal.css';

const GENDER_OPTIONS = [
    { value: 'male', label: 'Nam' },
    { value: 'female', label: 'Nữ' },
    { value: 'other', label: 'Khác' },
];
const USER_PHONE_SANITIZE_PATTERN = /[\s()-]/g;
const USER_PHONE_LOCAL_PATTERN = /^0\d{9}$/;

// Chuẩn hóa đầu vào số điện thoại để kiểm tra nhất quán với backend.
const normalizeVietnamPhoneNumber = (value) => {
    const rawValue = (value || '').toString().trim();
    if (!rawValue) return '';

    const sanitizedValue = rawValue.replace(USER_PHONE_SANITIZE_PATTERN, '');
    if (!sanitizedValue) return '';

    if (sanitizedValue.startsWith('+84')) {
        return `0${sanitizedValue.slice(3)}`;
    }

    if (sanitizedValue.startsWith('84')) {
        return `0${sanitizedValue.slice(2)}`;
    }

    return sanitizedValue;
};

const isValidVietnamPhoneNumber = (value) => {
    const normalizedValue = normalizeVietnamPhoneNumber(value);
    if (!normalizedValue) return true;
    return USER_PHONE_LOCAL_PATTERN.test(normalizedValue);
};

const normalizeGender = (value) => {
    const normalizedGender = (value || '').toString().trim().toLowerCase();
    return ['male', 'female', 'other'].includes(normalizedGender) ? normalizedGender : 'other';
};

const normalizeStatus = (status) => (status === 'inactive' ? 'inactive' : 'active');

const UserModal = ({ isOpen, onClose, onSubmit, initialData, isViewMode = false }) => {
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        phoneNumber: '',
        bod: '',
        gender: 'other',
        status: 'active',
        provider: 'email',
    });

    useEffect(() => {
        if (!initialData || !isOpen) return;

        let formattedDate = '';
        if (initialData.bod) {
            const date = new Date(initialData.bod);
            if (!Number.isNaN(date.getTime())) {
                formattedDate = date.toISOString().split('T')[0];
            }
        }

        // Đồng bộ dữ liệu hiển thị theo cấu trúc mới để form luôn nhất quán với API hiện tại.
        setFormData({
            name: initialData.name || '',
            email: initialData.email || '',
            phoneNumber: initialData.phoneNumber || '',
            bod: formattedDate,
            gender: normalizeGender(initialData.gender),
            status: normalizeStatus(initialData.status),
            provider: initialData.provider || 'email',
        });
    }, [initialData, isOpen]);

    const handleChange = (event) => {
        const { name, value } = event.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const handleToggleStatus = (event) => {
        const nextStatus = event.target.checked ? 'active' : 'inactive';
        setFormData((prev) => ({ ...prev, status: nextStatus }));
    };

    const handleSubmit = (event) => {
        event.preventDefault();
        const normalizedPhoneNumber = formData.phoneNumber.trim();

        if (!formData.name.trim()) {
            toast.warning('Vui lòng nhập tên người dùng.');
            return;
        }

        // Kiểm tra sớm tại form để người dùng nhận phản hồi ngay, trước khi gửi lên API.
        if (normalizedPhoneNumber && !isValidVietnamPhoneNumber(normalizedPhoneNumber)) {
            toast.warning('Số điện thoại không hợp lệ. Vui lòng nhập số điện thoại đúng 10 chữ số theo dạng 0xxxxxxxxx hoặc +84xxxxxxxxx.');
            return;
        }

        // Chỉ gửi các field được phép cập nhật theo hợp đồng API của module user.
        const payload = {
            name: formData.name.trim(),
            email: formData.email.trim(),
            phoneNumber: normalizedPhoneNumber,
            bod: formData.bod || null,
            gender: formData.gender,
            status: formData.status,
        };

        onSubmit(payload);
    };

    if (!isOpen) return null;

    return (
        <div className="user-modal-overlay" onClick={onClose}>
            <div className="user-modal-content user-modal" onClick={(event) => event.stopPropagation()}>
                <div className="modal-header">
                    <h2>{isViewMode ? 'Chi tiết người dùng' : 'Chỉnh sửa người dùng'}</h2>
                    <button className="close-btn" onClick={onClose}>
                        <FiX />
                    </button>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="modal-body">
                        <div className="form-grid">
                            <div className="form-group full-width">
                                <label>Họ và tên <span className="required">*</span></label>
                                <div className="input-wrapper">
                                    <FiUser className="input-icon" />
                                    <input
                                        type="text"
                                        name="name"
                                        value={formData.name}
                                        onChange={handleChange}
                                        placeholder="Nhập họ và tên..."
                                        required
                                        disabled={isViewMode}
                                    />
                                </div>
                            </div>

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

                            <div className="form-group">
                                <label>Số điện thoại</label>
                                <div className="input-wrapper">
                                    <FiPhone className="input-icon" />
                                    <input
                                        type="tel"
                                        name="phoneNumber"
                                        value={formData.phoneNumber}
                                        onChange={handleChange}
                                        placeholder="0xxxxxxxxx"
                                        pattern="(0[0-9]{9})|(\\+84[0-9]{9})"
                                        title="Số điện thoại hợp lệ đúng 10 chữ số, theo dạng 0xxxxxxxxx hoặc +84xxxxxxxxx."
                                        maxLength={12}
                                        disabled={isViewMode}
                                    />
                                </div>
                            </div>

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
                                        {GENDER_OPTIONS.map((option) => (
                                            <option key={option.value} value={option.value}>{option.label}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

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

                            <div className="form-group">
                                <label>Nhà cung cấp</label>
                                <div className="input-wrapper">
                                    <input type="text" value={(formData.provider || 'email').toUpperCase()} disabled readOnly />
                                </div>
                            </div>

                            <div className="form-group full-width">
                                <label>Trạng thái tài khoản</label>
                                <div className="status-control-panel">
                                    <div className="status-option">
                                        <label className="toggle-switch">
                                            <input
                                                type="checkbox"
                                                checked={formData.status === 'active'}
                                                onChange={handleToggleStatus}
                                                disabled={isViewMode}
                                            />
                                            <span className="modal-toggle-slider"></span>
                                        </label>
                                        <span className={`status-text ${formData.status === 'active' ? 'active' : ''}`}>
                                            {formData.status === 'active' ? 'Đang hoạt động' : 'Đã khóa'}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {!isViewMode && (
                        <div className="modal-footer">
                            <button type="button" className="btn-secondary" onClick={onClose}>Hủy bỏ</button>
                            <button type="submit" className="btn-primary">Lưu thay đổi</button>
                        </div>
                    )}
                </form>
            </div>
        </div>
    );
};

export default UserModal;
