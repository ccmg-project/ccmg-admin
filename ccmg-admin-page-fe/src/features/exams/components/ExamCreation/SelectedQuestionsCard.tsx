import React from 'react';
import { Card, Input, Button, List, Typography, Space, Badge, Tag } from 'antd';
import { CheckSquareOutlined, DeleteOutlined, SaveOutlined } from '@ant-design/icons';
import type { ExamQuestionItem } from '../../types';

const { Text } = Typography;

interface SelectedQuestionsCardProps {
  isViewMode: boolean;
  isEditMode: boolean;
  selectedQuestions: ExamQuestionItem[];
  filteredSelectedQuestions: ExamQuestionItem[];
  nameError: string;
  isCheckingName: boolean;
  isSubmitting: boolean;
  selectedSearchTerm: string;
  setSelectedSearchTerm: (val: string) => void;
  handleSave: () => void;
  removeFromSelection: (id: string) => void;
  clearSelection: () => void;
}

const SelectedQuestionsCard: React.FC<SelectedQuestionsCardProps> = ({
  isViewMode,
  isEditMode,
  selectedQuestions,
  filteredSelectedQuestions,
  nameError,
  isCheckingName,
  isSubmitting,
  selectedSearchTerm,
  setSelectedSearchTerm,
  handleSave,
  removeFromSelection,
  clearSelection,
}) => {
  const currentCount = selectedQuestions.length;

  return (
    <Card
      bordered={false}
      style={{
        borderRadius: 16,
        boxShadow: '0 4px 24px rgba(0,0,0,0.04)',
        display: 'flex',
        flexDirection: 'column',
        minHeight: 400,
        maxHeight: 'calc(100vh - 120px)',
        position: 'sticky',
        top: 24,
      }}
      bodyStyle={{ padding: 24, flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
    >
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Space size="middle">
          <Badge count={currentCount} showZero color="#1890ff">
            <div
              style={{
                width: 32,
                height: 32,
                background: 'rgba(var(--color-primary-rgb), 0.15)',
                borderRadius: 8,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <CheckSquareOutlined style={{ color: '#1890ff', fontSize: 16 }} />
            </div>
          </Badge>
          <span style={{ fontSize: 16, fontWeight: 600 }}>
            Đã chọn
          </span>
        </Space>
        {!isViewMode && currentCount > 0 && (
          <Button type="text" danger onClick={clearSelection} size="small">
            Xóa tất cả
          </Button>
        )}
      </div>

      <Input.Search
        placeholder="Tìm trong danh sách đã chọn..."
        allowClear
        value={selectedSearchTerm}
        onChange={(e) => setSelectedSearchTerm(e.target.value)}
        style={{ marginBottom: 16 }}
        size="large"
      />

      <div style={{ flex: 1, overflowY: 'auto', paddingRight: 8, margin: '-8px -8px 16px -8px', padding: 8 }}>
        {currentCount === 0 ? (
          <div style={{ textAlign: 'center', color: '#bfbfbf', marginTop: 40, fontSize: 14 }}>
            Chưa có câu hỏi nào được chọn.
          </div>
        ) : (
          <List
            dataSource={filteredSelectedQuestions}
            split={false}
            renderItem={(item, index) => (
              <List.Item
                className="selected-question-item"
                style={{
                  background: 'var(--bg-surface-soft)',
                  borderRadius: 12,
                  padding: '12px 16px',
                  marginBottom: 12,
                  border: '1px solid #f0f0f0',
                  transition: 'all 0.3s ease',
                }}
              >
                <div style={{ width: '100%', display: 'flex', gap: 12 }}>
                  <div
                    style={{
                      width: 28,
                      height: 28,
                      background: '#1890ff',
                      color: '#fff',
                      borderRadius: '50%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 13,
                      fontWeight: 600,
                      flexShrink: 0,
                      marginTop: 2,
                    }}
                  >
                    {index + 1}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Text
                      style={{
                        display: '-webkit-box',
                        WebkitLineClamp: 3,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                        lineHeight: '1.5',
                        marginBottom: 4,
                      }}
                    >
                      {item.content}
                    </Text>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        {item.id}
                      </Text>
                      {item.topicNumber && (
                        <Tag color="geekblue" style={{ fontSize: 11, border: 'none', borderRadius: 4, margin: 0 }}>
                          Chuyên đề {item.topicNumber}
                        </Tag>
                      )}
                    </div>
                  </div>
                  {!isViewMode && (
                    <Button
                      type="text"
                      danger
                      icon={<DeleteOutlined />}
                      onClick={() => removeFromSelection(String(item.id || ''))}
                      style={{ flexShrink: 0 }}
                    />
                  )}
                </div>
              </List.Item>
            )}
          />
        )}
      </div>

      {!isViewMode && (
        <Button
          type="primary"
          icon={<SaveOutlined />}
          size="large"
          block
          onClick={handleSave}
          loading={isCheckingName || isSubmitting}
          disabled={currentCount === 0 || !!nameError}
          style={{
            height: 50,
            fontSize: 16,
            fontWeight: 600,
            borderRadius: 8,
          }}
        >
          {isEditMode ? 'Cập nhật bộ đề' : 'Lưu bộ đề mới'}
        </Button>
      )}
    </Card>
  );
};

export default SelectedQuestionsCard;
