import React from 'react';
import { Card, Col, Row, Statistic, Typography } from 'antd';
import type { UserStatsItem } from '../../types';

type UserStatsProps = {
  stats: UserStatsItem[];
};

const CARD_GRADIENTS: Record<UserStatsItem['color'], string> = {
  primary: 'linear-gradient(135deg, #1d4ed8 0%, #2563eb 100%)',
  success: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
  secondary: 'linear-gradient(135deg, #475569 0%, #64748b 100%)',
};

const UserStats = ({ stats }: UserStatsProps) => (
  <Row gutter={[16, 16]} className="user-stats-row">
    {stats.map((stat) => (
      <Col key={stat.label} xs={24} md={8}>
        <Card
          className="user-stats-card"
          styles={{ body: { padding: 24 } }}
          style={{ background: CARD_GRADIENTS[stat.color], border: 'none' }}
        >
          {/* Statistic dùng chung format số liệu, Typography giữ nhãn thống nhất theo Ant Design. */}
          <div className="user-stats-content">
            <div>
              <Typography.Text className="user-stats-label">{stat.label}</Typography.Text>
              <Statistic value={stat.value} valueStyle={{ color: '#fff', fontWeight: 800 }} />
            </div>
            <div className="user-stats-icon">{stat.icon}</div>
          </div>
        </Card>
      </Col>
    ))}
  </Row>
);

export default UserStats;
