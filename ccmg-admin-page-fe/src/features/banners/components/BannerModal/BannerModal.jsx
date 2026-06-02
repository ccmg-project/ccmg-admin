// Modal thêm/sửa banner quảng cáo
import React, { useState, useEffect, useRef } from 'react';
import { FiX, FiUploadCloud } from 'react-icons/fi';
import { checkDuplicateBanner } from '../../../../services/bannerApi';
import useDebounce from '../../../../hooks/useDebounce';
import './BannerModal.css';

const BannerModal = ({ banner, onClose, onSubmit, isLoading, mode = 'create' }) => {
    const [formData, setFormData] = useState({
        title: '',
        description: '',
        imageUrl: '',
        linkUrl: '',
        status: 'active',
        position: 'HOME',
        startDate: new Date().toISOString().split('T')[0],
        endDate: '',
        imageFile: null // File ảnh được chọn
    });

    const [previewUrl, setPreviewUrl] = useState('');
    const [imageError, setImageError] = useState('');
    const [dateError, setDateError] = useState('');
    const [titleError, setTitleError] = useState(''); // State lỗi trùng tên
    const dateRowRef = useRef(null);
    const imageUploadRef = useRef(null);

    // Tạo debounce cho tiêu đề
    const debouncedTitle = useDebounce(formData.title, 500);

    // Scroll đến lỗi khi có dateError
    useEffect(() => {
        if (dateError && dateRowRef.current) {
            dateRowRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }, [dateError]);

    // Scroll đến lỗi khi có imageError
    useEffect(() => {
        if (imageError && imageUploadRef.current) {
            imageUploadRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }, [imageError]);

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

    // Effect kiểm tra trùng tên realtime
    useEffect(() => {
        const checkTitle = async () => {
            if (!debouncedTitle.trim()) {
                setTitleError('');
                return;
            }

            // Skip check nếu title không đổi so với ban đầu (khi edit)
            if (banner && debouncedTitle.trim() === banner.title) {
                return;
            }

            try {
                const result = await checkDuplicateBanner(debouncedTitle, banner ? banner.id : null);
                if (result.exists) {
                    setTitleError('Tiêu đề banner đã tồn tại');
                } else {
                    setTitleError('');
                }
            } catch (error) {
                console.error(error);
            }
        };

        checkTitle();
    }, [debouncedTitle, banner]);

    // Load data khi mở modal
    useEffect(() => {
        if (banner) {
            const resolvedStatus = banner.status;
            setFormData({
                ...banner,
                status: resolvedStatus,
                position: banner.position || 'HOME',
                startDate: formatDateTimeLocal(banner.startDate),
                endDate: formatDateTimeLocal(banner.endDate)
            });
            setPreviewUrl(banner.imageUrl);
        } else {
            // Reset form
            setFormData({
                title: '',
                description: '',
                imageUrl: '',
                linkUrl: '',
                status: 'active',
                position: 'HOME',
                startDate: '',
                endDate: '',
                imageFile: null
            });
            setPreviewUrl('');
        }
        setTitleError('');
    }, [banner]);

    // Xử lý nhập liệu
    const handleInputChange = (e) => {
        const { name, value, type, checked } = e.target;
        const newValue = type === 'checkbox' ? checked : value; // Boolean cho checkbox

        setFormData(prev => {
            const updated = { ...prev, [name]: newValue };
            if (name === 'status') {
                updated.status = checked ? 'active' : 'inactive';
            }

            // Validate ngày realtime
            if (name === 'startDate' || name === 'endDate') {
                const start = name === 'startDate' ? newValue : prev.startDate;
                const end = name === 'endDate' ? newValue : prev.endDate;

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
    };

    // Chọn file ảnh
    const handleFileChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            setFormData(prev => ({ ...prev, imageFile: file }));
            // Tạo URL preview
            const objectUrl = URL.createObjectURL(file);
            setPreviewUrl(objectUrl);
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();

        // Validate trùng tên
        if (titleError) return;

        // Validate: Phải có ảnh cho banner mới
        if (!banner && !formData.imageFile) {
            setImageError('Vui lòng tải lên hình ảnh quảng cáo');
            // Scroll đến vùng upload ảnh
            setTimeout(() => {
                const uploadArea = document.querySelector('.upload-placeholder');
                if (uploadArea) uploadArea.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 100);
            return;
        }
        setImageError('');

        // Validate: Ngày kết thúc phải sau ngày bắt đầu
        if (formData.startDate && formData.endDate && new Date(formData.endDate) <= new Date(formData.startDate)) {
            setDateError('Ngày kết thúc phải sau ngày bắt đầu');
            // Scroll đến input ngày
            setTimeout(() => {
                const dateInput = document.querySelector('input[name="startDate"]');
                if (dateInput) dateInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 100);
            return;
        }
        setDateError('');

        // Dùng FormData để gửi file
        const submitData = new FormData();
        submitData.append('title', formData.title);
        submitData.append('description', formData.description);
        submitData.append('linkUrl', formData.linkUrl);
        submitData.append('status', formData.status);
        submitData.append('position', formData.position || 'HOME');
        submitData.append('startDate', formData.startDate);
        submitData.append('endDate', formData.endDate);

        // Gửi file mới nếu có
        if (formData.imageFile) {
            submitData.append('image', formData.imageFile);
        } else {
            // Giữ ảnh cũ
            submitData.append('imageUrl', formData.imageUrl);
        }

        onSubmit(submitData);
    };

    // Dọn dẹp URL preview
    useEffect(() => {
        return () => {
            if (previewUrl && previewUrl.startsWith('blob:')) {
                URL.revokeObjectURL(previewUrl);
            }
        };
    }, [previewUrl]);

    const isViewMode = mode === 'view';
    const modalTitle = isViewMode ? 'Chi Tiết Banner' : (banner ? 'Chỉnh Sửa Banner' : 'Thêm Banner Mới');

    return (
        <div className="banner-modal-overlay" onClick={onClose}>
            <div className="banner-modal-content" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h3>{modalTitle}</h3>
                    <button className="close-btn" onClick={onClose}>
                        <FiX />
                    </button>
                </div>
                <form onSubmit={handleSubmit}>
                    <div className="modal-body">
                        {/* Tiêu đề */}
                        <div className="form-group">
                            <label>Tiêu đề {isViewMode ? '' : <span className="required">*</span>}</label>
                            <input
                                type="text"
                                name="title"
                                value={formData.title}
                                onChange={handleInputChange}
                                required
                                placeholder="Nhập tiêu đề chiến dịch"
                                disabled={isViewMode}
                                className={titleError ? 'input-error' : ''}
                            />
                            {titleError && <p className="error-text">{titleError}</p>}
                        </div>

                        {/* Mô tả */}
                        <div className="form-group">
                            <label>Mô tả {isViewMode ? '' : <span className="required">*</span>}</label>
                            <textarea
                                name="description"
                                value={formData.description}
                                onChange={handleInputChange}
                                rows="3"
                                required
                                placeholder="Mô tả ngắn gọn về chiến dịch..."
                                disabled={isViewMode}
                            />
                        </div>

                        {/* Link đích */}
                        <div className="form-group">
                            <label>Đường dẫn đích (Khi bấm vào banner) {isViewMode ? '' : <span className="required">*</span>}</label>
                            <input
                                type="url"
                                name="linkUrl"
                                value={formData.linkUrl}
                                onChange={handleInputChange}
                                required
                                placeholder="https://example.com/khuyen-mai"
                                disabled={isViewMode}
                            />
                        </div>

                        {/* Thời gian */}
                        <div className="form-row" ref={dateRowRef}>
                            <div className="form-group">
                                <label>Thời gian bắt đầu {isViewMode ? '' : <span className="required">*</span>}</label>
                                <input
                                    type="datetime-local"
                                    name="startDate"
                                    value={formData.startDate}
                                    onChange={handleInputChange}
                                    required
                                    disabled={isViewMode}
                                    className={dateError ? 'input-error' : ''}
                                />
                            </div>
                            <div className="form-group">
                                <label>Thời gian kết thúc {isViewMode ? '' : <span className="required">*</span>}</label>
                                <input
                                    type="datetime-local"
                                    name="endDate"
                                    value={formData.endDate}
                                    onChange={handleInputChange}
                                    required
                                    disabled={isViewMode}
                                    className={dateError ? 'input-error' : ''}
                                />
                            </div>
                        </div>
                        {dateError && <p className="error-text">{dateError}</p>}

                        {/* Trạng thái */}
                        <div className="form-group">
                            <label>Trạng thái</label>
                            <div className="toggle-label">
                                <label className={`toggle-switch ${isViewMode ? 'disabled' : ''}`}>
                                    <input
                                        type="checkbox"
                                        name="status"
                                        checked={formData.status === 'active'}
                                        onChange={handleInputChange}
                                        disabled={isViewMode}
                                    />
                                    <span className="modal-toggle-slider"></span>
                                </label>
                                <span className={`toggle-status-text ${formData.status === 'active' ? 'active' : ''}`}>
                                    {formData.status === 'active' ? 'Đang hoạt động' : 'Đang ẩn'}
                                </span>
                            </div>
                        </div>

                        <div className="form-group">
                            <label>Vị trí hiển thị</label>
                            <select
                                name="position"
                                value={formData.position || 'HOME'}
                                onChange={handleInputChange}
                                disabled={isViewMode}
                            >
                                <option value="HOME">HOME</option>
                                <option value="COURSE_HUB">COURSE_HUB</option>
                                <option value="EXAM_HUB">EXAM_HUB</option>
                                <option value="POPUP">POPUP</option>
                            </select>
                        </div>

                        {/* Upload ảnh */}
                        <div className="form-group" ref={imageUploadRef}>
                            <label>Hình ảnh quảng cáo {isViewMode ? '' : <span className="required">*</span>}</label>
                            <div className="image-upload-container">
                                {!isViewMode && (
                                    <input
                                        type="file"
                                        id="banner-image"
                                        accept="image/*"
                                        onChange={handleFileChange}
                                        style={{ display: 'none' }}
                                    />
                                )}
                                <label
                                    htmlFor={!isViewMode ? "banner-image" : undefined}
                                    className={`upload-placeholder banner-image-placeholder ${isViewMode ? 'view-only' : ''} ${imageError ? 'upload-error' : ''}`}
                                >
                                    {previewUrl ? (
                                        <img src={previewUrl} alt="Preview" className="preview-image-full banner-preview" />
                                    ) : (
                                        <div className="upload-content">
                                            <FiUploadCloud size={32} />
                                            <span>{isViewMode ? 'Không có hình ảnh' : 'Nhấn để tải ảnh lên'}</span>
                                        </div>
                                    )}
                                </label>
                                {imageError && <p className="error-text">{imageError}</p>}
                            </div>
                        </div>
                    </div>

                    <div className="modal-footer">
                        <button type="button" className="btn-cancel" onClick={onClose} disabled={isLoading}>
                            {isViewMode ? 'Đóng' : 'Hủy'}
                        </button>
                        {!isViewMode && (
                            <button type="submit" className="btn-save" disabled={isLoading || !!titleError}>
                                {isLoading ? 'Đang xử lý...' : (banner ? 'Lưu Thay Đổi' : 'Tạo Banner')}
                            </button>
                        )}
                    </div>
                </form>
            </div>
        </div>
    );
};

export default BannerModal;
