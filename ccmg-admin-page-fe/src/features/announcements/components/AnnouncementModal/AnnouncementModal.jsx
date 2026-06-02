// Modal thêm/sửa thông báo
import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';

import { FiX, FiLink, FiType } from 'react-icons/fi';
import { ANNOUNCEMENT_TYPES } from '../../constants';
import { checkDuplicateAnnouncement } from '../../../../services/announcementApi';
import useDebounce from '../../../../hooks/useDebounce';
import './AnnouncementModal.css';

const AnnouncementModal = ({ isOpen, onClose, onSubmit, initialData, isViewMode = false }) => {
    const [formData, setFormData] = useState({
        title: '',
        coverUrl: '',
        targetUrl: '',
        status: 'active',
        startDate: '',
        endDate: '',
        type: '',
        isForever: false,
    });
    const [dateError, setDateError] = useState('');
    const [titleError, setTitleError] = useState('');

    // Debounce title
    const debouncedTitle = useDebounce(formData.title, 500);

    // Chuẩn hóa tiêu đề để so sánh ổn định, tránh báo trùng sai do khác khoảng trắng/chữ hoa.
    const normalizeTitleForCompare = (value = '') => (
        value.toString().trim().replace(/\s+/g, ' ').toLowerCase()
    );

    // Format Date thành string cho input datetime-local (local timezone)
    const formatDateTimeLocal = (date) => {
        if (!date) return '';
        const d = new Date(date);
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        const hours = String(d.getHours()).padStart(2, '0');
        const minutes = String(d.getMinutes()).padStart(2, '0');
        return `${year}-${month}-${day}T${hours}:${minutes}`;
    };

    // Khi mở modal thì load dữ liệu
    useEffect(() => {
        if (initialData) {
            setFormData({
                ...initialData,
                status: initialData.status,
                startDate: formatDateTimeLocal(initialData.startDate),
                endDate: formatDateTimeLocal(initialData.endDate),
                type: initialData.type || '',
                isForever: !initialData.endDate,
            });
        } else {
            setFormData({
                title: '',
                coverUrl: '',
                targetUrl: '',
                status: 'active',
                startDate: '',
                endDate: '',
                type: '',
                isForever: false,
            });
        }
        setDateError(''); // làm mới lỗi ngày
        setTitleError(''); // làm mới lỗi tiêu đề
    }, [initialData, isOpen]);

    // Effect kiểm tra trùng tiêu đề realtime
    useEffect(() => {
        let isEffectCancelled = false;

        const normalizedDebouncedTitle = normalizeTitleForCompare(debouncedTitle);
        const normalizedInitialTitle = normalizeTitleForCompare(initialData?.title || '');
        const currentAnnouncementId = initialData?.id || initialData?._id || null;

        if (!normalizedDebouncedTitle) {
            setTitleError('');
            return () => {
                isEffectCancelled = true;
            };
        }

        // Khi chưa thay đổi tiêu đề so với bản gốc thì luôn coi là hợp lệ.
        if (initialData && normalizedDebouncedTitle === normalizedInitialTitle) {
            setTitleError('');
            return () => {
                isEffectCancelled = true;
            };
        }

        const checkTitle = async () => {
            try {
                const result = await checkDuplicateAnnouncement(
                    debouncedTitle.trim(),
                    currentAnnouncementId
                );

                if (isEffectCancelled) return;
                setTitleError(result.exists ? 'Tiêu đề thông báo đã tồn tại' : '');
            } catch (error) {
                if (isEffectCancelled) return;
                setTitleError('');
                console.error(error);
            }
        };

        checkTitle();
        return () => {
            isEffectCancelled = true;
        };
    }, [debouncedTitle, initialData?.id, initialData?._id, initialData?.title]);

    // Xử lý thay đổi input
    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;

        if (name === 'isForever') {
            setFormData(prev => ({
                ...prev,
                isForever: checked,
                endDate: checked ? '' : prev.endDate
            }));
            if (checked) setDateError(''); // Clear error nếu "forever" được chọn
        } else {
            setFormData(prev => {
                const updated = {
                    ...prev,
                    [name]: type === 'checkbox' ? checked : value
                };
                if (name === 'status') {
                    updated.status = checked ? 'active' : 'inactive';
                }

                // Validate ngày realtime
                if ((name === 'startDate' || name === 'endDate') && !updated.isForever) {
                    const start = name === 'startDate' ? value : prev.startDate;
                    const end = name === 'endDate' ? value : prev.endDate;

                    if (start && end && new Date(end) <= new Date(start)) {
                        setDateError('Ngày kết thúc phải sau ngày bắt đầu');
                    } else {
                        setDateError('');
                    }
                }

                // Xóa lỗi tiêu đề ngay lập tức
                if (name === 'title' && titleError) setTitleError('');

                return updated;
            });
        }
    };

    // Validate và submit
    const handleSubmit = (e) => {
        e.preventDefault();

        // Block submit nếu tiêu đề bị trùng
        if (titleError) return;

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
            if (start >= end) {
                setDateError('Ngày kết thúc phải sau ngày bắt đầu');
                // Scroll đến input ngày
                setTimeout(() => {
                    const dateInput = document.querySelector('input[name="startDate"]');
                    if (dateInput) dateInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }, 100);
                return;
            }
        }
        setDateError('');

        const submissionData = {
            title: formData.title,
            targetUrl: formData.targetUrl,
            type: formData.type,
            status: formData.status,
            startDate: formData.startDate,
            endDate: formData.isForever ? null : formData.endDate,
            order: initialData?.order ?? 1,
        };

        onSubmit(submissionData);
        onClose();
    };

    if (!isOpen) return null;

    return (
        <div className="announcement-modal-overlay" onClick={onClose}>
            <div className="announcement-modal-content announcement-modal" onClick={e => e.stopPropagation()}>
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
                                            className={titleError ? 'input-error' : ''}
                                        />
                                    </div>
                                    {titleError && <p className="error-text">{titleError}</p>}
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
                                                    className={dateError ? 'input-error' : ''}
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
                                                    className={dateError ? 'input-error' : ''}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                    {dateError && <p className="error-text">{dateError}</p>}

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
                                                    name="status"
                                                    checked={formData.status === 'active'}
                                                    onChange={handleChange}
                                                />
                                                <span className="modal-toggle-slider"></span>
                                            </label>
                                            <span className={`status-text ${formData.status === 'active' ? 'active' : ''}`}>
                                                {formData.status === 'active' ? 'Đang hoạt động' : 'Tạm ẩn'}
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
                            <button type="submit" className="btn-primary" disabled={!!titleError}>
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
