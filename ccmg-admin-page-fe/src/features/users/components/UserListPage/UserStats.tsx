import React from 'react';
import { Card, Col, Row, Statistic, Typography } from 'antd';
import type { UserStatsItem } from '../../types';

type UserStatsProps = {
  stats: UserStatsItem[];
};

// Định nghĩa màu sắc text/icon tinh tế hơn thay vì mảng màu lớn
const CARD_THEME: Record<UserStatsItem['color'], { iconBg: string; color: string }> = {
  primary: { iconBg: '#e6f4ff', color: '#1677ff' },
  success: { iconBg: '#f6ffed', color: '#52c41a' },
  secondary: { iconBg: '#f5f5f5', color: '#8c8c8c' },
};

const UserStats = ({ stats }: UserStatsProps) => (
  <Row gutter={[16, 16]} className="user-stats-row" style={{ marginBottom: 24 }}>
    {stats.map((stat) => {
      const theme = CARD_THEME[stat.color];
      return (
        <Col key={stat.label} xs={24} md={8}>
          <Card
            className="user-stats-card-minimal"
            bordered={false}
            styles={{ body: { padding: '20px 24px' } }}
            style={{ borderRadius: 8, boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <Typography.Text type="secondary" style={{ fontSize: 14, fontWeight: 500, textTransform: 'uppercase' }}>
                  {stat.label}
                </Typography.Text>
                <Statistic value={stat.value} valueStyle={{ color: '#1f2937', fontWeight: 600, fontSize: 28, marginTop: 4 }} />
              </div>
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 12,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 24,
                  backgroundColor: theme.iconBg,
                  color: theme.color,
                }}
              >
                {stat.icon}
              </div>
            </div>
          </Card>
        </Col>
      );
    })}
  </Row>
);

export default UserStats;
