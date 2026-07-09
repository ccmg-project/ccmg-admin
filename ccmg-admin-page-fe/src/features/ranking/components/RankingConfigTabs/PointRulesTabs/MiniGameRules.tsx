import React from 'react';
import { Form, InputNumber, Typography, Row, Col, Divider, Tooltip } from 'antd';
import { InfoCircleOutlined } from '@ant-design/icons';

const { Text } = Typography;

export const MiniGameRules: React.FC = () => {
  return (
    <>
      <Col span={24} style={{ marginTop: 16 }}>
        <SpaceTitle title="Trò chơi nhỏ (Mini Game)" tooltip="Điểm thưởng khi người dùng tham gia và hoàn thành các mini game trên hệ thống" />
        <Divider style={{ margin: '12px 0' }} />
      </Col>
      <Col xs={24} sm={12} md={8}>
        <Form.Item 
          name={['pointRules', 'miniGameComplete']} 
          label="Hoàn thành Mini Game"
          tooltip="Số điểm cơ bản khi hoàn thành một lượt chơi mini game"
        >
          <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" />
        </Form.Item>
      </Col>
      <Col xs={24} sm={12} md={8}>
        <Form.Item 
          name={['pointRules', 'miniGameFirstCompletionBonus']} 
          label="Thưởng lần đầu hoàn thành"
          tooltip="Điểm thưởng thêm khi hoàn thành mini game lần đầu tiên"
        >
          <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" />
        </Form.Item>
      </Col>
      <Col xs={24} sm={12} md={8}>
        <Form.Item 
          name={['pointRules', 'miniGamePerfectBonus']} 
          label="Thưởng hoàn hảo (Perfect)"
          tooltip="Điểm thưởng đặc biệt khi đạt thành tích hoàn hảo trong mini game"
        >
          <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" />
        </Form.Item>
      </Col>
    </>
  );
};

// Component tiện ích để hiển thị tiêu đề kèm Tooltip hướng dẫn
const SpaceTitle: React.FC<{ title: string; tooltip: string }> = ({ title, tooltip }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
    <Text strong>{title}</Text>
    <Tooltip title={tooltip}>
      <InfoCircleOutlined style={{ color: 'var(--text-muted)' }} />
    </Tooltip>
  </div>
);
