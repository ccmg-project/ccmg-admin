import React from 'react';
import { FiAlertTriangle } from 'react-icons/fi';
import './ImportErrorModal.css';

const ImportErrorModal = ({ isOpen, onClose, missingQuestions }) => {
    if (!isOpen) return null;

    return (
        <div className="import-error-modal-overlay" onClick={onClose}>
            <div className="import-error-modal" onClick={e => e.stopPropagation()}>
                <div className="error-modal-header">
                    <div className="icon-wrapper">
                        <FiAlertTriangle />
                    </div>
                    <h3>Không thể Import</h3>
                </div>

                <div className="error-modal-body">
                    <p className="error-summary">
                        Hệ thống phát hiện <strong>{missingQuestions.length} câu hỏi</strong> dưới đây CHƯA CÓ trong ngân hàng dữ liệu.
                        <br />
                        Để đảm bảo tính toàn vẹn, vui lòng tạo trước các câu hỏi này rồi thử lại.
                    </p>

                    <div className="missing-list">
                        {missingQuestions.map((q, index) => (
                            <div key={index} className="missing-item">
                                <span className="index">{index + 1}.</span>
                                <span className="content">{q}</span>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="error-modal-footer">
                    <button className="btn-close-modal" onClick={onClose}>
                        Đã hiểu
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ImportErrorModal;
