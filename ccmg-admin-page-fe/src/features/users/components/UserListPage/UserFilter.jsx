// Component bộ lọc và tìm kiếm người dùng
import React from 'react';
import { FiSearch, FiFilter, FiRefreshCw } from 'react-icons/fi';

const UserFilter = ({ onRefresh, onSearch }) => {
    // Handler thay đổi từ khóa tìm kiếm
    const handleSearchChange = (e) => {
        if (onSearch) {
            onSearch(e.target.value);
        }
    };

    return (
        <div className="controls-bar">
            {/* Ô tìm kiếm */}
            <div className="search-box">
                <FiSearch className="search-icon" />
                <input
                    type="text"
                    placeholder="Tìm kiếm theo tên, email, sđt..."
                    onChange={handleSearchChange}
                />
            </div>

            {/* Các nút điều khiển */}
            <div className="action-buttons">
                <button className="btn-filter">
                    <FiFilter /> Lọc
                </button>
                <button className="btn-refresh" onClick={onRefresh}>
                    <FiRefreshCw /> Làm mới
                </button>
            </div>
        </div>
    );
};

export default UserFilter;
