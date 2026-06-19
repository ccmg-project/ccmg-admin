import React from 'react';
import { Card, Input, InputNumber, Typography } from 'antd';
import { ClockCircleOutlined } from '@ant-design/icons';

const { Text } = Typography;

interface ExamConfigCardProps {
  name: string;
  duration: number;
  nameError: string;
  isViewMode: boolean;
  onNameChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onDurationChange: (val: number | null) => void;
}

const ExamConfigCard: React.FC<ExamConfigCardProps> = ({
  name,
  duration,
  nameError,
  isViewMode,
  onNameChange,
  onDurationChange,
}) => {
  return (
    <Card
      bordered={false}
      style={{ borderRadius: 16, boxShadow: '0 4px 24px rgba(0,0,0,0.04)', marginBottom: 24 }}
      headStyle={{ borderBottom: '1px solid #f0f0f0', padding: '16px 24px' }}
      bodyStyle={{ padding: 24 }}
      title={<span style={{ fontSize: 16, fontWeight: 600 }}>Cấu hình đề thi</span>}
    >
      <div style={{ marginBottom: 20 }}>
        <div style={{ marginBottom: 8 }}>
          <Text strong style={{ fontSize: 14 }}>
            Tên bộ đề <span style={{ color: '#ff4d4f' }}>*</span>
          </Text>
        </div>
        <Input
          size="large"
          placeholder="Ví dụ: Đề thi thử số 1"
          value={name}
          onChange={onNameChange}
          disabled={isViewMode}
          status={nameError ? 'error' : ''}
          style={{ borderRadius: 8 }}
        />
        {nameError && (
          <Text type="danger" style={{ fontSize: 12, marginTop: 4, display: 'block' }}>
            {nameError}
          </Text>
        )}
      </div>
      <div>
        <div style={{ marginBottom: 8 }}>
          <Text strong style={{ fontSize: 14 }}>
            Thời gian (giây) <span style={{ color: '#ff4d4f' }}>*</span>
          </Text>
        </div>
        <InputNumber
          size="large"
          addonBefore={<ClockCircleOutlined />}
          min={1}
          value={duration}
          onChange={onDurationChange}
          disabled={isViewMode}
          style={{ width: '100%', borderRadius: 8 }}
        />
      </div>
    </Card>
  );
};

export default ExamConfigCard;
