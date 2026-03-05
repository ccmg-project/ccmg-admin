// Modal xác nhận hành động - dùng cho xóa, cập nhật,...
import React from 'react';
import { FiX, FiAlertTriangle } from 'react-icons/fi';
import './ConfirmationModal.css';

const ConfirmationModal = ({
    isOpen,
    onClose,
    onConfirm,
    title = 'Xác nhận hành động',
    message = 'Bạn có chắc chắn muốn thực hiện hành động này?',
    confirmLabel = 'Xác nhận',
    cancelLabel = 'Hủy bỏ',
    isDanger = false,
    isLoading = false
}) => {
    if (!isOpen) return null;

    return (
        <div className="confirmation-modal-overlay" onClick={onClose}>
            <div className="confirmation-modal" onClick={e => e.stopPropagation()}>
                <button className="modal-close-btn" onClick={onClose}>
                    <FiX />
                </button>

                <div className="modal-content-wrapper">
                    {/* Icon cảnh báo cho hành động nguy hiểm */}
                    {isDanger && (
                        <div className="warning-icon">
                            <FiAlertTriangle />
                        </div>
                    )}

                    <h3 className="modal-title">{title}</h3>
                    <div className="modal-message">{message}</div>

                    <div className="modal-actions">
                        <button
                            className="btn-cancel"
                            onClick={onClose}
                            disabled={isLoading}
                        >
                            {cancelLabel}
                        </button>
                        <button
                            className={`btn-confirm ${isDanger ? 'danger' : 'primary'}`}
                            onClick={onConfirm}
                            disabled={isLoading}
                        >
                            {isLoading ? 'Đang xử lý...' : confirmLabel}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ConfirmationModal;
