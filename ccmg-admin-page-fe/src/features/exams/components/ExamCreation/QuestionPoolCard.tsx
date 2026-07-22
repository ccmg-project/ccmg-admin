import React from 'react';
import { Card, Space, Button, Upload, Tooltip, Select, Input, Typography, Tag, Table } from 'antd';
import type { TableProps } from 'antd';
import {
  FileTextOutlined,
  UploadOutlined,
  ReloadOutlined,
  SwapOutlined,
} from '@ant-design/icons';
import type { ExamQuestionItem } from '../../types';

const { Text } = Typography;

interface QuestionPoolCardProps {
  isViewMode: boolean;
  questionsCount: number;
  filteredQuestions: ExamQuestionItem[];
  isLoadingPool: boolean;
  selectedIds: Set<string>;
  searchTerm: string;
  setSearchTerm: (val: string) => void;
  poolTopicFilter: string;
  setPoolTopicFilter: (val: string) => void;
  questionType: string;
  availableTopicOptions: { label: string; value: number }[];
  isImporting: boolean;
  isRandomizing: boolean;
  randomButtonLabel: string;
  handleImportDocx: (file: File) => void;
  handleRandomSelect: () => void;
  refetch: () => void;
  toggleSelection: (record: ExamQuestionItem, selected: boolean) => void;
  handleSelectAll: (selected: boolean) => void;
}

const QuestionPoolCard: React.FC<QuestionPoolCardProps> = ({
  isViewMode,
  questionsCount,
  filteredQuestions,
  isLoadingPool,
  selectedIds,
  searchTerm,
  setSearchTerm,
  poolTopicFilter,
  setPoolTopicFilter,
  questionType,
  availableTopicOptions,
  isImporting,
  isRandomizing,
  randomButtonLabel,
  handleImportDocx,
  handleRandomSelect,
  refetch,
  toggleSelection,
  handleSelectAll,
}) => {
  const columnsPool: TableProps<ExamQuestionItem>['columns'] = [
    {
      title: 'Nội dung câu hỏi',
      dataIndex: 'content',
      key: 'content',
      render: (text, record) => (
        <div>
          <Text style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
            {text}
          </Text>
          <div style={{ marginTop: 2 }}>
            <Text type="secondary" style={{ fontSize: 12, marginRight: 8 }}>
              {record.id}
            </Text>
            {record.isPriority && (
              <Tag color="gold" style={{ padding: '0 4px', fontSize: 11, border: 'none' }}>
                ★ Ưu tiên
              </Tag>
            )}
          </div>
        </div>
      ),
    },
  ];

  return (
    <Card
      bordered={false}
      style={{ borderRadius: 16, boxShadow: '0 4px 24px rgba(0,0,0,0.04)', height: '100%' }}
      headStyle={{ borderBottom: '1px solid #f0f0f0', padding: '16px 24px' }}
      bodyStyle={{ padding: 24 }}
      title={
        <Space>
          <div
            style={{
              width: 32,
              height: 32,
              background: '#f0f5ff',
              color: '#2f54eb',
              borderRadius: 8,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <FileTextOutlined style={{ fontSize: 16 }} />
          </div>
          <span style={{ fontSize: 18, fontWeight: 600 }}>
            Kho câu hỏi
            <Text type="secondary" style={{ fontWeight: 'normal', fontSize: 14, marginLeft: 8 }}>
              ({filteredQuestions.length}{filteredQuestions.length !== questionsCount ? `/${questionsCount}` : ''})
            </Text>
          </span>
        </Space>
      }
      extra={null}
    >
      <Space wrap style={{ marginBottom: 16, width: '100%' }} size="middle">
        <Input.Search
          placeholder="Tìm kiếm nội dung câu hỏi..."
          allowClear
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          style={{ width: 280 }}
          size="large"
        />
        {questionType === 'multiple-choice' && (
          <Select
            style={{ width: 220 }}
            value={poolTopicFilter}
            onChange={(val) => setPoolTopicFilter(val)}
            size="large"
            options={[
              { label: 'Tất cả chuyên đề', value: 'all' },
              ...availableTopicOptions,
            ]}
          />
        )}
        {!isViewMode && (
          <Space>
            <Upload
              accept=".docx"
              showUploadList={false}
              beforeUpload={(file) => {
                handleImportDocx(file);
                return false;
              }}
            >
              <Button icon={<UploadOutlined />} loading={isImporting} size="large" style={{ borderRadius: 8 }}>
                Import DOCX
              </Button>
            </Upload>
            <Tooltip title="Làm mới">
              <Button icon={<ReloadOutlined />} onClick={() => refetch()} size="large" style={{ borderRadius: 8 }} />
            </Tooltip>
            {questionType === 'multiple-choice' && (
              <Button
                icon={<SwapOutlined />}
                onClick={handleRandomSelect}
                loading={isRandomizing}
                disabled={isLoadingPool}
                size="large"
                style={{ borderRadius: 8 }}
              >
                {randomButtonLabel}
              </Button>
            )}
          </Space>
        )}
      </Space>
      <Table
        size="small"
        showHeader={false}
        dataSource={filteredQuestions}
        columns={columnsPool}
        rowKey="id"
        loading={isLoadingPool}
        pagination={{ pageSize: 10, showSizeChanger: false, style: { marginTop: 16 } }}
        rowClassName={() => 'hover-row-effect'}
        rowSelection={
          isViewMode
            ? undefined
            : {
                selectedRowKeys: Array.from(selectedIds),
                onSelect: (record, selected) => toggleSelection(record, selected),
                onSelectAll: (selected) => handleSelectAll(selected),
              }
        }
      />
    </Card>
  );
};

export default QuestionPoolCard;
