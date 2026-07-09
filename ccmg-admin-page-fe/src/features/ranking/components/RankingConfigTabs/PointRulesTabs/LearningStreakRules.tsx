import React from 'react';
import { Form, InputNumber, Button, Typography, Row, Col, Divider, Tooltip } from 'antd';
import { PlusOutlined, DeleteOutlined, InfoCircleOutlined } from '@ant-design/icons';

const { Text } = Typography;

export const LearningStreakRules: React.FC = () => {
  return (
    <>
      <Col span={24} style={{ marginTop: 16 }}>
        <SpaceTitle title="Chuỗi học tập liên tiếp (Learning Streak)" tooltip="Điểm thưởng khi người dùng duy trì việc học liên tục nhiều ngày liền" />
        <Divider style={{ margin: '12px 0' }} />
      </Col>
      <Col span={24}>
        {/* Render danh sách động cho các mốc chuỗi ngày học */}
        <Form.List name={['pointRules', 'learningStreakArray']}>
          {(fields, { add, remove }) => (
            <>
              {fields.length > 0 && (
                <Row gutter={16} style={{ marginBottom: 8, fontWeight: 500 }}>
                  <Col span={8}>Số ngày liên tiếp</Col>
                  <Col span={10}>Điểm thưởng</Col>
                  <Col span={6}>Thao tác</Col>
                </Row>
              )}
              {fields.map(({ key, name, ...restField }) => (
                <Row key={key} gutter={16} align="middle" style={{ marginBottom: 12 }}>
                  <Col span={8}>
                    <Form.Item
                      {...restField}
                      name={[name, 'days']}
                      rules={[{ required: true, message: 'Nhập số ngày' }]}
                      style={{ marginBottom: 0 }}
                    >
                      <InputNumber min={1} style={{ width: '100%' }} addonAfter="ngày" placeholder="VD: 3" />
                    </Form.Item>
                  </Col>
                  <Col span={10}>
                    <Form.Item
                      {...restField}
                      name={[name, 'points']}
                      rules={[{ required: true, message: 'Nhập số điểm' }]}
                      style={{ marginBottom: 0 }}
                    >
                      <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" placeholder="VD: 50" />
                    </Form.Item>
                  </Col>
                  <Col span={6}>
                    <Button 
                      type="text" 
                      danger 
                      icon={<DeleteOutlined />} 
                      onClick={() => remove(name)}
                    >
                      Xóa
                    </Button>
                  </Col>
                </Row>
              ))}
              <Form.Item style={{ marginBottom: 0, marginTop: fields.length > 0 ? 0 : 8 }}>
                <Button type="dashed" onClick={() => add()} block icon={<PlusOutlined />}>
                  Thêm mốc chuỗi ngày học
                </Button>
              </Form.Item>
            </>
          )}
        </Form.List>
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
