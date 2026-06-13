import React from 'react';

type UseClampedPaginationOptions = {
  pageSize: number;
  initialPage?: number;
  resetKey?: unknown;
};

// Quản lý phân trang cục bộ và tự đưa page về vùng hợp lệ khi dữ liệu thay đổi.
const useClampedPagination = <T,>(
  items: T[],
  {
    pageSize,
    initialPage = 1,
    resetKey,
  }: UseClampedPaginationOptions
) => {
  const [currentPage, setCurrentPage] = React.useState(initialPage);

  const totalPages = React.useMemo(
    () => Math.max(1, Math.ceil(items.length / pageSize)),
    [items.length, pageSize]
  );

  // Đưa người dùng về trang đầu khi điều kiện lọc/tìm kiếm thay đổi.
  React.useEffect(() => {
    setCurrentPage(initialPage);
  }, [initialPage, resetKey]);

  // Chặn trường hợp xóa hoặc reload làm page hiện tại vượt quá tổng số trang.
  React.useEffect(() => {
    setCurrentPage((page) => Math.min(Math.max(page, 1), totalPages));
  }, [totalPages]);

  const paginatedItems = React.useMemo(
    () => items.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [currentPage, items, pageSize]
  );

  return {
    currentPage,
    setCurrentPage,
    totalPages,
    paginatedItems,
  };
};

export default useClampedPagination;
