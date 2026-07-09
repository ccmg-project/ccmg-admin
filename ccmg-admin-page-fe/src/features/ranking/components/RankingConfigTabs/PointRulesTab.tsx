import React from 'react';
import { Card, Typography, Row } from 'antd';
import { BasicActivityRules } from './PointRulesTabs/BasicActivityRules';
import { MockExamRules } from './PointRulesTabs/MockExamRules';
import { MiniGameRules } from './PointRulesTabs/MiniGameRules';
import { LearningStreakRules } from './PointRulesTabs/LearningStreakRules';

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
        <BasicActivityRules />
        <MockExamRules />
        <MiniGameRules />
        <LearningStreakRules />
      </Row>
    </Card>
  );
};
