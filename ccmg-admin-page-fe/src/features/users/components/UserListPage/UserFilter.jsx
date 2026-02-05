import React from 'react';
import { FiRefreshCw } from 'react-icons/fi';
import SearchInput from '../../../../components/common/SearchInput';

const UserFilter = ({ onRefresh, searchTerm, onSearchChange }) => {
    return (
        <div className="user-filter-toolbar">
            <div className="filter-container">
                <SearchInput
                    value={searchTerm}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="Tìm kiếm theo tên người dùng..."
                    className="user-search-box"
                />

                <button className="btn-refresh" onClick={onRefresh} title="Làm mới danh sách">
                    <FiRefreshCw />
                </button>
            </div>
        </div>
    );
};

export default UserFilter;
