import React from 'react';
import { Pagination as AntdPagination } from 'antd';
import './Pagination.css';

type PaginationProps = {
  total: number;
  page: number;
  limit: number;
  onPageChange: (page: number) => void;
};

const Pagination = ({
  total,
  page,
  limit,
  onPageChange,
}: PaginationProps) => {
  const totalPages = Math.ceil(total / limit);

  // Không hiển thị phân trang khi dữ liệu rỗng hoặc chỉ có một trang.
  if (total === 0 || totalPages <= 1) return null;

  return (
    <div className="pagination-container">
      <AntdPagination
        current={page}
        pageSize={limit}
        total={total}
        showSizeChanger={false}
        onChange={onPageChange}
      />
    </div>
  );
};

export default Pagination;
