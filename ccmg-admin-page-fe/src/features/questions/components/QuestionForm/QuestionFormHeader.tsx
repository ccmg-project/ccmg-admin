import React from 'react';
import { Card, Space, Typography, Button, Segmented, Flex } from 'antd';
import { EyeOutlined, SyncOutlined, SaveOutlined } from '@ant-design/icons';
import { useFormContext } from 'react-hook-form';
import { useQuestionFormContext } from './QuestionFormContext';
import EditModeBadge from '../../../../components/common/EditModeBadge';

const { Title, Text } = Typography;

const QuestionFormHeader: React.FC = () => {
  const { 
    isEditing, 
    onSyncExamHistories, 
    isSyncingExamHistories, 
    canSyncExamHistories, 
    syncExamHistoryTooltip,
    isSaving,
    onSave,
    contentError,
    onPreview
  } = useQuestionFormContext();
  const { watch, setValue } = useFormContext();
  const questionType = watch('type');
  
  return (
    <Flex justify="space-between" align="flex-start" style={{ marginBottom: 24 }}>
      <div>
        <Title level={3} style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
          {isEditing ? 'Chỉnh sửa câu hỏi' : 'Tạo câu hỏi mới'}
          {isEditing && <EditModeBadge />}
        </Title>
        <Text type="secondary">Nhập thông tin câu hỏi, đáp án và giải thích chi tiết.</Text>
      </div>
      
      <Space>
        <Button icon={<EyeOutlined />} onClick={onPreview}>Xem trước</Button>
        {isEditing && (
          <Button 
            icon={<SyncOutlined />} 
            disabled={!canSyncExamHistories} 
            loading={isSyncingExamHistories}
            title={syncExamHistoryTooltip}
            onClick={onSyncExamHistories}
          >
            Cập nhật lịch sử thi
          </Button>
        )}
        <Button 
          type="primary" 
          icon={<SaveOutlined />} 
          loading={isSaving} 
          onClick={onSave}
          disabled={Boolean(contentError)}
        >
          {isSaving ? 'Đang lưu...' : (isEditing ? 'Cập nhật câu hỏi' : 'Lưu câu hỏi')}
        </Button>
        {!isEditing && (
          <Segmented
            options={[
              { label: 'Trắc nghiệm', value: 'multiple-choice' },
              { label: 'Tự luận', value: 'essay' }
            ]}
            value={questionType}
            onChange={(val) => setValue('type', val as string)}
          />
        )}
      </Space>
    </Flex>
  );
};

export default QuestionFormHeader;
