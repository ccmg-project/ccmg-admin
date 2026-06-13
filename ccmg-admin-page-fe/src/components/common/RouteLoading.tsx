import React from 'react';

type RouteLoadingProps = {
  label?: string;
  fullPage?: boolean;
  className?: string;
  style?: React.CSSProperties;
};

// Loading toàn trang dùng cho các route cần chờ auth hoặc dữ liệu khởi tạo.
const RouteLoading = ({
  label = 'Loading...',
  fullPage = true,
  className = '',
  style,
}: RouteLoadingProps) => {
  const containerClassName = [
    'd-flex justify-content-center align-items-center',
    fullPage ? 'min-vh-100' : '',
    className,
  ].filter(Boolean).join(' ');

  return (
  <div className={containerClassName} style={style}>
    <div className="spinner-border text-primary" role="status">
      <span className="visually-hidden">{label}</span>
    </div>
  </div>
  );
};

export default RouteLoading;
