// Modal thêm/sửa/xem chủ đề
import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { checkDuplicateTopic } from '../../../../services/topicApi';
import useDebounce from '../../../../hooks/useDebounce';
import './TopicModal.css';

const TopicModal = ({ show, isEditing, isViewing, topic, category, courseId, onClose, onSubmit }) => {
    const [formData, setFormData] = useState({ topicName: '', description: '' });
    const [nameError, setNameError] = useState('');
    const [isChecking, setIsChecking] = useState(false);

    // debounce tên chủ đề để kiểm tra trùng lặp
    const debouncedName = useDebounce(formData.topicName, 500);

    // Reset error khi modal mở/đóng hoặc topic thay đổi
    useEffect(() => {
        setNameError('');
        setIsChecking(false);
    }, [show, topic]);

    // Check duplicate name effect
    useEffect(() => {
        if (isViewing) return;

        let isActive = true;

        const checkName = async () => {
            if (!debouncedName.trim()) {
                if (isActive) setNameError('');
                return;
            }

            // Bỏ qua kiểm tra nếu tên không thay đổi từ ban đầu (trong chế độ chỉnh sửa)
            if (isEditing && topic && debouncedName.trim() === topic.topicName) {
                return;
            }

            if (isActive) setIsChecking(true);
            try {
                if (courseId) {
                    const result = await checkDuplicateTopic(courseId, debouncedName, isEditing ? topic?.id : null);
                    if (isActive) {
                        if (result.exists) {
                            setNameError('Tên chủ đề đã tồn tại trong danh mục này.');
                        } else {
                            setNameError('');
                        }
                    }
                }
            } catch (error) {
                console.error(error);
            } finally {
                if (isActive) setIsChecking(false);
            }
        };

        checkName();

        return () => { isActive = false; };
    }, [debouncedName, courseId, isEditing, topic, isViewing]);

    // Điền form khi mở modal
    useEffect(() => {
        if (show && topic) {
            setFormData(topic);
        } else if (show && !topic) {
            setFormData({ topicName: '', description: '' });
        } else if (!show) {
            setFormData({ topicName: '', description: '' });
            setNameError('');
        }
    }, [show, topic]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
        // Xóa lỗi ngay lập tức khi bắt đầu nhập
        if (name === 'topicName' && nameError) setNameError('');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (isViewing) return;

        // Ngăn lưu nếu đang kiểm tra hoặc có lỗi
        if (isChecking) {
            toast.warning('Đang kiểm tra tên chủ đề...');
            return;
        }

        if (nameError) {
            toast.warning('Vui lòng sửa lỗi tên chủ đề.');
            return;
        }

        // Kiểm tra lại trước khi lưu
        if (!isEditing || (topic && formData.topicName.trim() !== topic.topicName)) {
            try {
                setIsChecking(true);
                const result = await checkDuplicateTopic(courseId, formData.topicName, isEditing ? topic?.id : null);
                if (result.exists) {
                    setNameError('Tên chủ đề đã tồn tại.');
                    toast.error('Tên chủ đề đã tồn tại.');
                    setIsChecking(false);
                    return;
                }
            } catch (err) {
                console.error(err);
                setIsChecking(false);
                return;
            }
            setIsChecking(false);
        }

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
                        {!isViewing && category && (
                            <span className="category-badge-small">
                                {category === 'CO_SO' ? 'Kiến thức Cơ sở' : 'Kiến thức Chuyên môn'}
                            </span>
                        )}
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
                                className={`form-input-custom ${nameError ? 'input-error' : ''}`}
                                value={formData.topicName}
                                onChange={handleChange}
                                required={!isViewing}
                                placeholder={isViewing ? "" : "Nhập tên chủ đề..."}
                                readOnly={isViewing}
                                autoFocus={!isViewing}
                            />
                            {nameError && <div className="text-danger mt-1 small" style={{ fontSize: '0.85rem' }}>{nameError}</div>}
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
                            <button type="submit" className="btn-submit" disabled={!!nameError}>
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
