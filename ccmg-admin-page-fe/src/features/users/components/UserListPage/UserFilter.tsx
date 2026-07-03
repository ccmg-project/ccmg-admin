import React from 'react';
import { ReloadOutlined } from '@ant-design/icons';
import { Button, Select, Space } from 'antd';
import SearchInput from '../../../../components/common/SearchInput';
import type { UserPlatformFilter } from '../../types';

type UserFilterProps = {
  onRefresh: () => void;
  searchTerm: string;
  onSearchChange: (value: string) => void;
  platformFilter: UserPlatformFilter;
  onPlatformFilterChange: (value: UserPlatformFilter) => void;
  isRefreshing?: boolean;
};

export const PLATFORM_OPTIONS: Array<{ value: UserPlatformFilter; label: string }> = [
  { value: 'all', label: 'Tất cả nền tảng' },
  { value: 'zalo', label: 'Zalo' },
  { value: 'flutter', label: 'Flutter App' },
];

const UserFilter = ({
  onRefresh,
  searchTerm,
  onSearchChange,
  platformFilter,
  onPlatformFilterChange,
  isRefreshing = false,
}: UserFilterProps) => (
  <Space.Compact block className="user-filter-toolbar">
    {/* Ô tìm kiếm dùng component chung đã bọc AntD Input để đồng bộ trải nghiệm tìm kiếm. */}
    <SearchInput
      value={searchTerm}
      onChange={(event) => onSearchChange(event.target.value)}
      placeholder="Tìm kiếm theo tên, email hoặc số điện thoại..."
      className="user-search-box"
    />

    {/* Select nền tảng dùng option tập trung để desktop và mobile không lệch dữ liệu. */}
    <Select<UserPlatformFilter>
      value={platformFilter}
      options={PLATFORM_OPTIONS}
      onChange={onPlatformFilterChange}
      aria-label="Lọc theo nền tảng"
      className="user-platform-select"
    />

    <Button
      icon={<ReloadOutlined />}
      loading={isRefreshing}
      onClick={onRefresh}
      title="Làm mới danh sách"
      className="btn-icon"
    />
  </Space.Compact>
);

export default UserFilter;
