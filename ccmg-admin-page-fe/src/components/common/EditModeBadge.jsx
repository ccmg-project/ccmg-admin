// Badge hiển thị trạng thái "Đang chỉnh sửa"
import React from 'react';
import PropTypes from 'prop-types';
import { FiEdit3 } from 'react-icons/fi';
import './EditModeBadge.css';

const EditModeBadge = ({ label = "Đang chỉnh sửa", className = "" }) => {
    return (
        <span className={`edit-mode-badge ${className}`}>
            <FiEdit3 /> {label}
        </span>
    );
};

EditModeBadge.propTypes = {
    label: PropTypes.string,
    className: PropTypes.string,
};

export default EditModeBadge;
