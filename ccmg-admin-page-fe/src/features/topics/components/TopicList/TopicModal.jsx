// Modal thêm/sửa/xem chủ đề
import React, { useState, useEffect } from 'react';
import './TopicModal.css';

const TopicModal = ({ show, isEditing, isViewing, topic, onClose, onSubmit }) => {
    const [formData, setFormData] = useState({ topicName: '', description: '' });

    // Populate form khi mở modal
    useEffect(() => {
        if (show && topic) {
            setFormData(topic);
        } else if (show && !topic) {
            setFormData({ topicName: '', description: '' });
        }
    }, [show, topic]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (isViewing) return;
        onSubmit(formData);
    };

    if (!show) return null;

    return (
        <div className="topic-modal" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
            <div className="topic-modal-content">
                {/* Header */}
                <div className="modal-header-custom">
                    <h3>
                        {isViewing ? 'Chi tiết Chủ đề' : (isEditing ? 'Cập nhật Chủ đề' : 'Thêm Chủ đề Mới')}
                    </h3>
                    <button type="button" className="close-btn-custom" onClick={onClose}>&times;</button>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="modal-body-custom">
                        {/* Tên chủ đề */}
                        <div className="form-group-custom">
                            <label>Tên Chủ đề {!isViewing && <span className="text-danger">*</span>}</label>
                            <input
                                type="text"
                                name="topicName"
                                className="form-input-custom"
                                value={formData.topicName}
                                onChange={handleChange}
                                required={!isViewing}
                                placeholder={isViewing ? "" : "Nhập tên chủ đề..."}
                                readOnly={isViewing}
                                autoFocus={!isViewing}
                            />
                        </div>

                        {/* Mô tả */}
                        <div className="form-group-custom">
                            <label>Mô tả ngắn {!isViewing && <span className="text-danger">*</span>}</label>
                            <textarea
                                name="description"
                                className="form-input-custom"
                                rows="3"
                                value={formData.description}
                                onChange={handleChange}
                                required={!isViewing}
                                placeholder={isViewing ? "Không có mô tả" : "Nhập mô tả ngắn gọn..."}
                                readOnly={isViewing}
                            ></textarea>
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="modal-footer-custom">
                        <button type="button" className="btn-cancel" onClick={onClose}>
                            {isViewing ? 'Đóng' : 'Hủy bỏ'}
                        </button>
                        {!isViewing && (
                            <button type="submit" className="btn-submit">
                                {isEditing ? 'Lưu thay đổi' : 'Tạo chủ đề'}
                            </button>
                        )}
                    </div>
                </form>
            </div>
        </div>
    );
};

export default TopicModal;
