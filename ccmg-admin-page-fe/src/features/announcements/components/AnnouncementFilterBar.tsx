import { Button, Card, Flex, Input, Select, Space } from 'antd';
import { PlusOutlined, ReloadOutlined, SaveOutlined } from '@ant-design/icons';
import type { AnnouncementFilter } from '../types';

type AnnouncementFilterBarProps = {
  filter: AnnouncementFilter;
  searchTerm: string;
  isSavingReorder: boolean;
  hasPendingReorder: boolean;
  isReorderEnabled: boolean;
  isRefreshing: boolean;
  onFilterChange: (value: AnnouncementFilter) => void;
  onSearchChange: (value: string) => void;
  onSaveReorder: () => void;
  onRefresh: () => void;
  onAddAnnouncement: () => void;
};

const AnnouncementFilterBar = ({
  filter,
  searchTerm,
  isSavingReorder,
  hasPendingReorder,
  isReorderEnabled,
  isRefreshing,
  onFilterChange,
  onSearchChange,
  onSaveReorder,
  onRefresh,
  onAddAnnouncement,
}: AnnouncementFilterBarProps) => {
  return (
    <Card className="announcement-toolbar" bordered={false}>
      <Flex gap="middle" wrap="wrap" justify="space-between" align="center" className="announcement-toolbar-content">
        <Space wrap size={12}>
          <Select
            value={filter}
            onChange={onFilterChange}
            options={[
              { label: 'Tất cả', value: 'all' },
              { label: 'Đang hiển thị', value: 'active' },
              { label: 'Đã ẩn', value: 'hidden' },
            ]}
            style={{ minWidth: 150 }}
          />
          <Input.Search
            allowClear
            className="announcement-search"
            value={searchTerm}
            placeholder="Tìm kiếm thông báo..."
            onChange={(event) => onSearchChange(event.target.value)}
          />
        </Space>
        <Space wrap size={12}>
          <Button
            icon={<SaveOutlined />}
            loading={isSavingReorder}
            disabled={!hasPendingReorder || !isReorderEnabled}
            onClick={onSaveReorder}
          >
            Lưu thứ tự
          </Button>
          <Button
            icon={<ReloadOutlined spin={isRefreshing} />}
            onClick={onRefresh}
            disabled={isRefreshing}
          >
            Làm mới
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={onAddAnnouncement}>
            Thêm thông báo
          </Button>
        </Space>
      </Flex>
    </Card>
  );
};

export default AnnouncementFilterBar;
