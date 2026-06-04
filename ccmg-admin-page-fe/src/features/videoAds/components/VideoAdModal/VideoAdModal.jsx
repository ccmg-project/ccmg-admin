// Modal thêm/sửa video ads
import React, { useEffect, useRef, useState } from 'react';
import { FiX, FiUploadCloud } from 'react-icons/fi';
import useDebounce from '../../../../hooks/useDebounce';
import { checkDuplicateVideoAd } from '../../../../services/videoAdApi';
import '../../../banners/components/BannerModal/BannerModal.css';
import './VideoAdModal.css';

const VideoAdModal = ({ videoAd, onClose, onSubmit, isLoading, mode = 'create' }) => {
    const [formData, setFormData] = useState({
        title: '',
        description: '',
        videoUrl: '',
        linkUrl: '',
        status: 'active',
        position: 'HOME',
        startDate: new Date().toISOString().split('T')[0],
        endDate: '',
        videoFile: null,
    });

    const [previewUrl, setPreviewUrl] = useState('');
    const [videoError, setVideoError] = useState('');
    const [dateError, setDateError] = useState('');
    const [titleError, setTitleError] = useState('');
    const dateRowRef = useRef(null);
    const videoUploadRef = useRef(null);

    const debouncedTitle = useDebounce(formData.title, 500);

    useEffect(() => {
        if (dateError && dateRowRef.current) {
            dateRowRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }, [dateError]);

    useEffect(() => {
        if (videoError && videoUploadRef.current) {
            videoUploadRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }, [videoError]);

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

    // Kiểm tra trùng tiêu đề realtime
    useEffect(() => {
        const checkTitle = async () => {
            if (!debouncedTitle.trim()) {
                setTitleError('');
                return;
            }

            if (videoAd && debouncedTitle.trim() === videoAd.title) {
                return;
            }

            try {
                const result = await checkDuplicateVideoAd(debouncedTitle, videoAd ? videoAd.id : null);
                if (result.exists) {
                    setTitleError('Tiêu đề video ads đã tồn tại');
                } else {
                    setTitleError('');
                }
            } catch (error) {
                console.error(error);
            }
        };

        checkTitle();
    }, [debouncedTitle, videoAd]);

    // Load data khi mở modal
    useEffect(() => {
        if (videoAd) {
            setFormData({
                ...videoAd,
                status: videoAd.status,
                position: videoAd.position || 'HOME',
                startDate: formatDateTimeLocal(videoAd.startDate),
                endDate: formatDateTimeLocal(videoAd.endDate),
                videoFile: null,
            });
            setPreviewUrl(videoAd.videoUrl);
        } else {
            setFormData({
                title: '',
                description: '',
                videoUrl: '',
                linkUrl: '',
                status: 'active',
                position: 'HOME',
                startDate: '',
                endDate: '',
                videoFile: null,
            });
            setPreviewUrl('');
        }
        setTitleError('');
        setVideoError('');
        setDateError('');
    }, [videoAd]);

    const handleInputChange = (e) => {
        const { name, value, type, checked } = e.target;
        const newValue = type === 'checkbox' ? checked : value;

        setFormData((prev) => {
            const updated = { ...prev, [name]: newValue };
            if (name === 'status') {
                updated.status = checked ? 'active' : 'inactive';
            }

            if (name === 'startDate' || name === 'endDate') {
                const start = name === 'startDate' ? newValue : prev.startDate;
                const end = name === 'endDate' ? newValue : prev.endDate;

                if (start && end && new Date(end) <= new Date(start)) {
                    setDateError('Ngày kết thúc phải sau ngày bắt đầu');
                } else {
                    setDateError('');
                }
            }

            if (name === 'title' && titleError) setTitleError('');

            return updated;
        });
    };

    const handleFileChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            setFormData((prev) => ({ ...prev, videoFile: file }));
            const objectUrl = URL.createObjectURL(file);
            setPreviewUrl(objectUrl);
            setVideoError('');
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();

        if (titleError) return;

        if (!videoAd && !formData.videoFile) {
            setVideoError('Vui lòng tải lên video quảng cáo');
            setTimeout(() => {
                const uploadArea = document.querySelector('.upload-placeholder');
                if (uploadArea) uploadArea.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 100);
            return;
        }
        setVideoError('');

        if (formData.startDate && formData.endDate && new Date(formData.endDate) <= new Date(formData.startDate)) {
            setDateError('Ngày kết thúc phải sau ngày bắt đầu');
            setTimeout(() => {
                const dateInput = document.querySelector('input[name="startDate"]');
                if (dateInput) dateInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 100);
            return;
        }
        setDateError('');

        const submitData = new FormData();
        submitData.append('title', formData.title);
        submitData.append('description', formData.description);
        submitData.append('linkUrl', formData.linkUrl);
        submitData.append('status', formData.status);
        submitData.append('position', formData.position || 'HOME');
        submitData.append('startDate', formData.startDate);
        submitData.append('endDate', formData.endDate);

        if (formData.videoFile) {
            submitData.append('video', formData.videoFile);
        } else {
            submitData.append('videoUrl', formData.videoUrl);
        }

        onSubmit(submitData);
    };

    useEffect(() => {
        return () => {
            if (previewUrl && previewUrl.startsWith('blob:')) {
                URL.revokeObjectURL(previewUrl);
            }
        };
    }, [previewUrl]);

    const isViewMode = mode === 'view';
    const modalTitle = isViewMode ? 'Chi tiết video ads' : (videoAd ? 'Chỉnh sửa video ads' : 'Thêm video ads mới');

    return (
        <div className="banner-modal-overlay" onClick={onClose}>
            <div className="banner-modal-content video-ad-modal-content" onClick={(e) => e.stopPropagation()}>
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
                                placeholder="Nhập tiêu đề video ads"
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
                                placeholder="Mô tả ngắn gọn về video ads..."
                                disabled={isViewMode}
                            />
                        </div>

                        {/* Link đích */}
                        <div className="form-group">
                            <label>Đường dẫn đích (khi bấm vào video) {isViewMode ? '' : <span className="required">*</span>}</label>
                            <input
                                type="url"
                                name="linkUrl"
                                value={formData.linkUrl}
                                onChange={handleInputChange}
                                required
                                placeholder="https://..."
                                disabled={isViewMode}
                            />
                        </div>

                        {/* Thời gian */}
                        <div className="form-row" ref={dateRowRef}>
                            <div className="form-group">
                                <label>Ngày bắt đầu {isViewMode ? '' : <span className="required">*</span>}</label>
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
                                <label>Ngày kết thúc {isViewMode ? '' : <span className="required">*</span>}</label>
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

                        {/* Upload video */}
                        <div className="form-group" ref={videoUploadRef}>
                            <label>Video quảng cáo {isViewMode ? '' : <span className="required">*</span>}</label>
                            <div className="image-upload-container">
                                {!isViewMode && (
                                    <input
                                        type="file"
                                        id="video-ads-file"
                                        accept="video/*"
                                        onChange={handleFileChange}
                                        style={{ display: 'none' }}
                                    />
                                )}
                                <label
                                    htmlFor={!isViewMode ? 'video-ads-file' : undefined}
                                    className={`upload-placeholder video-ads-placeholder ${isViewMode ? 'view-only' : ''} ${videoError ? 'upload-error' : ''}`}
                                >
                                    {previewUrl ? (
                                        <video src={previewUrl} controls className="preview-image-full video-ads-preview" />
                                    ) : (
                                        <div className="upload-content">
                                            <FiUploadCloud size={32} />
                                            <span>{isViewMode ? 'Không có video' : 'Nhấn để tải video lên'}</span>
                                        </div>
                                    )}
                                </label>
                                {videoError && <p className="error-text">{videoError}</p>}
                            </div>
                        </div>
                    </div>

                    <div className="modal-footer">
                        <button type="button" className="btn-cancel" onClick={onClose} disabled={isLoading}>
                            {isViewMode ? 'Đóng' : 'Hủy'}
                        </button>
                        {!isViewMode && (
                            <button type="submit" className="btn-save" disabled={isLoading || !!titleError}>
                                {isLoading ? 'Đang xử lý...' : (videoAd ? 'Lưu thay đổi' : 'Tạo video ads')}
                            </button>
                        )}
                    </div>
                </form>
            </div>
        </div>
    );
};

export default VideoAdModal;
