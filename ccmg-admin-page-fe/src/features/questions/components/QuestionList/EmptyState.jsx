// Component trạng thái rỗng - hiển thị khi không có dữ liệu
import React from 'react';
import PropTypes from 'prop-types';

const EmptyState = ({ message = 'Không có câu hỏi nào' }) => {
    return (
        <div className="empty-state text-center py-5">
            <div className="empty-icon mb-3">📭</div>
            <p className="text-muted">{message}</p>
        </div>
    );
};

EmptyState.propTypes = {
    message: PropTypes.string,
};

export default EmptyState;
