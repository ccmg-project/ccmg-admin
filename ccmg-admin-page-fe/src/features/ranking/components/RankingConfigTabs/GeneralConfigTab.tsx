import React from 'react';
import { Form, InputNumber, Card, Typography } from 'antd';

const { Text } = Typography;

export const GeneralConfigTab: React.FC = () => {
  return (
    <Card bordered={false} className="ranking-config-card">
      <div style={{ marginBottom: 24 }}>
        <Typography.Title level={5} style={{ marginTop: 0 }}>Cài đặt Chung</Typography.Title>
        <Text type="secondary">
          Các cài đặt cơ bản ảnh hưởng đến toàn bộ hệ thống điểm thưởng của người dùng.
        </Text>
      </div>

      <Form.Item
        name="dailyPointCap"
        label="Giới hạn điểm tối đa mỗi ngày"
        rules={[{ required: true, message: 'Vui lòng nhập giới hạn điểm' }]}
        extra="Số điểm tối đa một người dùng có thể nhận được trong một ngày. Việc này giúp chống gian lận và cày cuốc quá mức."
      >
        <InputNumber min={0} style={{ width: 250 }} addonAfter="điểm / ngày" />
      </Form.Item>
    </Card>
  );
};
