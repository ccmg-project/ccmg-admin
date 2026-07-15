import React from 'react';
import { Button, Input, Select, Dropdown, MenuProps, Typography, Flex, Card, Space, Drawer } from 'antd';
import { ReloadOutlined, PlusOutlined, FilterOutlined, SearchOutlined, ToolOutlined } from '@ant-design/icons';
import type { DataActionItem } from '../../../../shared/types/ui';

const { Text, Title } = Typography;

export type FilterOption = {
  value: string;
  label: string;
};

type QuestionListToolbarProps = {
  questionTypeOptions: Array<FilterOption>;
  categoryOptions: Array<FilterOption>;
  statusOptions: Array<FilterOption>;
  topicNumberOptions: Array<FilterOption>;
  languageOptions: Array<FilterOption>;
  sortOptions: Array<FilterOption>;
  filterType: string;
  filterCategory: string;
  filterStatus: string;
  filterTopicNumber: string;
  filterLanguage: string;
  sortBy: string;
  searchTerm: string;
  filteredQuestionsCount: number;
  totalQuestionsCount: number;
  isRefreshing?: boolean;
  isMobileFilterOpen: boolean;
  dataActions: DataActionItem[];
  onFilterTypeChange: (value: string) => void;
  onFilterCategoryChange: (value: string) => void;
  onFilterStatusChange: (value: string) => void;
  onFilterTopicNumberChange: (value: string) => void;
  onFilterLanguageChange: (value: string) => void;
  onSortChange: (value: string) => void;
  onSearchChange: (value: string) => void;
  onRefresh: () => void;
  onCreateQuestion: () => void;
  onOpenMobileFilters: () => void;
  onCloseMobileFilters: () => void;
};

const QuestionListToolbar: React.FC<QuestionListToolbarProps> = ({
  questionTypeOptions,
  categoryOptions,
  statusOptions,
  topicNumberOptions,
  languageOptions,
  sortOptions,
  filterType,
  filterCategory,
  filterStatus,
  filterTopicNumber,
  filterLanguage,
  sortBy,
  searchTerm,
  filteredQuestionsCount,
  totalQuestionsCount,
  isRefreshing = false,
  isMobileFilterOpen,
  dataActions,
  onFilterTypeChange,
  onFilterCategoryChange,
  onFilterStatusChange,
  onFilterTopicNumberChange,
  onFilterLanguageChange,
  onSortChange,
  onSearchChange,
  onRefresh,
  onCreateQuestion,
  onOpenMobileFilters,
  onCloseMobileFilters,
}) => {
  // Chuyển đổi dataActions thành MenuProps cho AntD Dropdown
  const dropdownMenuOptions: MenuProps = {
    items: dataActions.map((action) => ({
      key: action.key,
      label: action.label,
      icon: action.icon,
      disabled: action.disabled,
      onClick: () => {
        if (!action.disabled && action.onClick) {
          action.onClick();
        }
      },
    })),
  };

  const handleMobileActionClick = async (action: DataActionItem) => {
    if (action.disabled) return;
    await action.onClick();
    onCloseMobileFilters();
  };

  return (
    <Card 
      bordered={false} 
      style={{ marginBottom: 24, borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}
      bodyStyle={{ padding: '20px 24px' }}
    >
      <Flex vertical gap={20}>
        {/* Header Section */}
        <Flex justify="space-between" align="flex-start" wrap="wrap" gap={16}>
          <div>
            <Title level={3} style={{ margin: 0 }}>Ngân hàng câu hỏi</Title>
            <Text type="secondary">Quản lý và tìm kiếm câu hỏi trắc nghiệm & tự luận dễ dàng.</Text>
          </div>
          
          <Space wrap>
            <Button 
              icon={<ReloadOutlined />} 
              onClick={onRefresh} 
              loading={isRefreshing}
              className="d-none d-md-flex"
            >
              Làm mới
            </Button>

            <Dropdown menu={dropdownMenuOptions} trigger={['click']}>
              <Button icon={<ToolOutlined />}>Công cụ dữ liệu</Button>
            </Dropdown>
            
            <Button 
              type="primary" 
              icon={<PlusOutlined />} 
              onClick={onCreateQuestion}
            >
              Thêm câu hỏi
            </Button>
            
            <Button 
              className="d-md-none" // Hiển thị trên mobile để mở filter
              icon={<FilterOutlined />} 
              onClick={onOpenMobileFilters} 
            />
          </Space>
        </Flex>

        {/* Desktop Filters Section */}
        <div className="d-none d-md-block">
          {/* Cập nhật Dark Theme: Thay vì fix cứng màu xám (#fafafa), dùng biến CSS để tự đổi màu */}
          <Flex wrap="wrap" gap={16} align="center" style={{ backgroundColor: 'var(--bg-surface-soft)', padding: 16, borderRadius: 8 }}>
            <Input.Search
              placeholder="Tìm nội dung câu hỏi..."
              allowClear
              value={searchTerm}
              onChange={(e) => onSearchChange(e.target.value)}
              style={{ width: 280 }}
            />
            
            <Select
              value={filterType}
              onChange={onFilterTypeChange}
              options={questionTypeOptions}
              style={{ minWidth: 140 }}
              placeholder="Loại câu hỏi"
            />
            
            <Select
              value={filterCategory}
              onChange={onFilterCategoryChange}
              options={categoryOptions}
              style={{ minWidth: 150 }}
              placeholder="Lĩnh vực"
            />
            
            <Select
              value={filterTopicNumber}
              onChange={onFilterTopicNumberChange}
              options={topicNumberOptions}
              style={{ minWidth: 160 }}
              placeholder="Chuyên đề"
            />

            <Select
              value={filterLanguage}
              onChange={onFilterLanguageChange}
              options={languageOptions}
              style={{ minWidth: 150 }}
              placeholder="Ngôn ngữ bản dịch"
            />

            <Select
              value={filterStatus}
              onChange={onFilterStatusChange}
              options={statusOptions}
              style={{ minWidth: 120 }}
              placeholder="Trạng thái"
            />

            <Select
              value={sortBy}
              onChange={onSortChange}
              options={sortOptions}
              style={{ minWidth: 150 }}
              placeholder="Sắp xếp"
            />
          </Flex>
        </div>

        {/* Counter Section */}
        <Flex justify="flex-end">
          <Text type="secondary">
            Kết quả lọc: <Text strong>{filteredQuestionsCount}</Text> / {totalQuestionsCount} câu hỏi
          </Text>
        </Flex>
      </Flex>

      {/* Mobile Drawer */}
      <Drawer
        title="Bộ lọc & Tìm kiếm"
        placement="right"
        onClose={onCloseMobileFilters}
        open={isMobileFilterOpen}
        width={300}
      >
        <Flex vertical gap={16}>
          <div>
            <Text strong>Tìm kiếm</Text>
            <Input.Search
              placeholder="Nội dung câu hỏi..."
              value={searchTerm}
              onChange={(e) => onSearchChange(e.target.value)}
              style={{ marginTop: 8 }}
            />
          </div>

          <div>
            <Text strong>Loại câu hỏi</Text>
            <Select
              value={filterType}
              onChange={onFilterTypeChange}
              options={questionTypeOptions}
              style={{ width: '100%', marginTop: 8 }}
            />
          </div>

          <div>
            <Text strong>Lĩnh vực</Text>
            <Select
              value={filterCategory}
              onChange={onFilterCategoryChange}
              options={categoryOptions}
              style={{ width: '100%', marginTop: 8 }}
            />
          </div>
          
          <div>
            <Text strong>Chuyên đề</Text>
            <Select
              value={filterTopicNumber}
              onChange={onFilterTopicNumberChange}
              options={topicNumberOptions}
              style={{ width: '100%', marginTop: 8 }}
            />
          </div>

          <div>
            <Text strong>Ngôn ngữ bản dịch</Text>
            <Select
              value={filterLanguage}
              onChange={onFilterLanguageChange}
              options={languageOptions}
              style={{ width: '100%', marginTop: 8 }}
            />
          </div>

          <div>
            <Text strong>Trạng thái</Text>
            <Select
              value={filterStatus}
              onChange={onFilterStatusChange}
              options={statusOptions}
              style={{ width: '100%', marginTop: 8 }}
            />
          </div>

          <div>
            <Text strong>Sắp xếp</Text>
            <Select
              value={sortBy}
              onChange={onSortChange}
              options={sortOptions}
              style={{ width: '100%', marginTop: 8 }}
            />
          </div>

          <Card size="small" title="Công cụ dữ liệu" style={{ marginTop: 16 }}>
            <Flex vertical gap={8}>
              {dataActions.map((action) => (
                <Button
                  key={action.key}
                  block
                  disabled={action.disabled}
                  onClick={() => handleMobileActionClick(action)}
                  icon={action.icon}
                >
                  {action.label}
                </Button>
              ))}
            </Flex>
          </Card>

          <Button 
            type="primary" 
            block 
            icon={<ReloadOutlined />} 
            loading={isRefreshing} 
            onClick={() => { onRefresh(); onCloseMobileFilters(); }}
            style={{ marginTop: 'auto' }}
          >
            Làm mới danh sách
          </Button>
        </Flex>
      </Drawer>
    </Card>
  );
};

export default QuestionListToolbar;
