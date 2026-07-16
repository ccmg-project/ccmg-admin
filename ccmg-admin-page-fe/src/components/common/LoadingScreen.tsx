import React from 'react';
import { Spin } from 'antd';

const LoadingScreen: React.FC = () => {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        height: '100vh',
        width: '100vw',
        backgroundColor: 'var(--bg-main, #f5f5f5)'
      }}
    >
      <Spin size="large" tip="Đang tải dữ liệu..." />
    </div>
  );
};

export default LoadingScreen;
