import React from 'react';
import { Form, InputNumber, Typography, Row, Col, Divider } from 'antd';

const { Text } = Typography;

export const BasicActivityRules: React.FC = () => {
  return (
    <>
      <Col span={24}>
        <Text strong>Hoạt động cơ bản</Text>
        <Divider style={{ margin: '12px 0' }} />
      </Col>
      <Col xs={24} sm={12} md={8}>
        <Form.Item 
          name={['pointRules', 'dailyLogin']} 
          label="Đăng nhập hàng ngày"
          tooltip="Số điểm người dùng nhận được khi đăng nhập lần đầu tiên trong ngày"
        >
          <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" />
        </Form.Item>
      </Col>
      <Col xs={24} sm={12} md={8}>
        <Form.Item 
          name={['pointRules', 'videoLessonComplete']} 
          label="Hoàn thành bài học Video"
          tooltip="Số điểm người dùng nhận được khi học xong một bài video"
        >
          <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" />
        </Form.Item>
      </Col>
      <Col xs={24} sm={12} md={8}>
        <Form.Item 
          name={['pointRules', 'interactiveLessonComplete']} 
          label="Hoàn thành bài học tương tác"
          tooltip="Số điểm người dùng nhận được khi hoàn thành một bài học tương tác"
        >
          <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" />
        </Form.Item>
      </Col>
      <Col xs={24} sm={12} md={8}>
        <Form.Item 
          name={['pointRules', 'correctQuestion']} 
          label="Mỗi câu trả lời đúng"
          tooltip="Số điểm thưởng cho mỗi câu hỏi được trả lời chính xác"
        >
          <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" />
        </Form.Item>
      </Col>
    </>
  );
};
