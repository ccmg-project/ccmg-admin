import React from 'react';
import { FiRefreshCw } from 'react-icons/fi';
import SearchInput from '../../../../components/common/SearchInput';

const PLATFORM_OPTIONS = [
    { value: 'all', label: 'Tất cả nền tảng' },
    { value: 'zalo', label: 'Zalo' },
    { value: 'flutter', label: 'Flutter App' },
];

const UserFilter = ({ onRefresh, searchTerm, onSearchChange, platformFilter, onPlatformFilterChange }) => {
    return (
        <div className="user-filter-toolbar">
            <div className="filter-container">
                <SearchInput
                    value={searchTerm}
                    onChange={(event) => onSearchChange(event.target.value)}
                    placeholder="Tìm kiếm theo tên, email hoặc số điện thoại..."
                    className="user-search-box"
                />

                {/* Bộ lọc nền tảng để phân tách nhanh user theo nhóm provider. */}
                <select
                    className="platform-filter-select"
                    value={platformFilter}
                    onChange={(event) => onPlatformFilterChange(event.target.value)}
                    aria-label="Lọc theo nền tảng"
                >
                    {PLATFORM_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.label}
                        </option>
                    ))}
                </select>

                <button className="btn-refresh" onClick={onRefresh} title="Làm mới danh sách">
                    <FiRefreshCw />
                </button>
            </div>
        </div>
    );
};

export default UserFilter;
