import React from 'react';
import { Form, InputNumber, Card, Typography, Row, Col, Divider } from 'antd';

const { Text } = Typography;

export const PointRulesTab: React.FC = () => {
  return (
    <Card bordered={false} className="ranking-config-card">
      <div style={{ marginBottom: 24 }}>
        <Typography.Title level={5} style={{ marginTop: 0 }}>Quy tắc Cộng điểm (Point Rules)</Typography.Title>
        <Text type="secondary">
          Thiết lập số điểm người dùng nhận được khi hoàn thành các hoạt động trong hệ thống.
        </Text>
      </div>

      <Row gutter={[24, 16]}>
        {/* Nhóm hoạt động cơ bản */}
        <Col span={24}>
          <Text strong>Hoạt động cơ bản</Text>
          <Divider style={{ margin: '12px 0' }} />
        </Col>
        <Col xs={24} sm={12} md={8}>
          <Form.Item name={['pointRules', 'dailyLogin']} label="Đăng nhập hàng ngày">
            <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12} md={8}>
          <Form.Item name={['pointRules', 'videoLessonComplete']} label="Hoàn thành bài học Video">
            <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12} md={8}>
          <Form.Item name={['pointRules', 'interactiveLessonComplete']} label="Hoàn thành bài học tương tác">
            <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" />
          </Form.Item>
        </Col>

        {/* Nhóm bài tập & kỳ thi */}
        <Col span={24} style={{ marginTop: 16 }}>
          <Text strong>Bài tập & Kỳ thi</Text>
          <Divider style={{ margin: '12px 0' }} />
        </Col>
        <Col xs={24} sm={12} md={8}>
          <Form.Item name={['pointRules', 'correctQuestion']} label="Mỗi câu trả lời đúng">
            <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12} md={8}>
          <Form.Item name={['pointRules', 'practiceComplete']} label="Hoàn thành luyện tập (≥ 60%)">
            <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12} md={8}>
          <Form.Item name={['pointRules', 'practiceScore90Bonus']} label="Thưởng luyện tập (≥ 90%)">
            <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12} md={8}>
          <Form.Item name={['pointRules', 'practiceScore100Bonus']} label="Thưởng luyện tập (Tuyệt đối 100%)">
            <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12} md={8}>
          <Form.Item name={['pointRules', 'mockExamSubmit']} label="Nộp bài thi thử (Hợp lệ)">
            <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12} md={8}>
          <Form.Item name={['pointRules', 'mockExamPassedBonus']} label="Thưởng thi thử (Đạt)">
            <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" />
          </Form.Item>
        </Col>

        {/* Nhóm Mini Game */}
        <Col span={24} style={{ marginTop: 16 }}>
          <Text strong>Trò chơi nhỏ (Mini Game)</Text>
          <Divider style={{ margin: '12px 0' }} />
        </Col>
        <Col xs={24} sm={12} md={8}>
          <Form.Item name={['pointRules', 'miniGameComplete']} label="Hoàn thành Mini Game">
            <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12} md={8}>
          <Form.Item name={['pointRules', 'miniGameFirstCompletionBonus']} label="Thưởng lần đầu hoàn thành">
            <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12} md={8}>
          <Form.Item name={['pointRules', 'miniGamePerfectBonus']} label="Thưởng hoàn hảo (Perfect)">
            <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" />
          </Form.Item>
        </Col>

        {/* Nhóm Nhiệm vụ */}
        <Col span={24} style={{ marginTop: 16 }}>
          <Text strong>Nhiệm vụ (Missions)</Text>
          <Divider style={{ margin: '12px 0' }} />
        </Col>
        <Col xs={24} sm={12} md={12}>
          <Form.Item name={['pointRules', 'dailyMissionComplete']} label="Hoàn thành nhiệm vụ ngày">
            <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12} md={12}>
          <Form.Item name={['pointRules', 'weeklyMissionComplete']} label="Hoàn thành nhiệm vụ tuần">
            <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" />
          </Form.Item>
        </Col>

        {/* Chuỗi học tập (Learning Streak) */}
        <Col span={24} style={{ marginTop: 16 }}>
          <Text strong>Chuỗi học tập liên tiếp (Learning Streak)</Text>
          <Divider style={{ margin: '12px 0' }} />
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Form.Item name={['pointRules', 'learningStreak', '3']} label="Chuỗi 3 ngày">
            <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Form.Item name={['pointRules', 'learningStreak', '7']} label="Chuỗi 7 ngày">
            <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Form.Item name={['pointRules', 'learningStreak', '15']} label="Chuỗi 15 ngày">
            <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Form.Item name={['pointRules', 'learningStreak', '30']} label="Chuỗi 30 ngày">
            <InputNumber min={0} style={{ width: '100%' }} addonAfter="điểm" />
          </Form.Item>
        </Col>
      </Row>
    </Card>
  );
};
