import React from 'react';

type UseClampedPaginationOptions = {
  pageSize: number;
  initialPage?: number;
  resetKey?: unknown;
};

// Quản lý phân trang cục bộ và tự đưa trang hiện tại về phạm vi hợp lệ khi dữ liệu thay đổi.
const useClampedPagination = <T,>(
  items: T[] = [],
  {
    pageSize,
    initialPage = 1,
    resetKey,
  }: UseClampedPaginationOptions
) => {
  const [currentPage, setCurrentPage] = React.useState(initialPage);

  // Chuẩn hóa input về mảng để các màn hình không bị crash nếu API trả về wrapper object ngoài dự kiến.
  const safeItems = React.useMemo(
    () => (Array.isArray(items) ? items : []),
    [items]
  );

  // Tính tổng số trang tối thiểu là 1 để UI pagination luôn có trạng thái hợp lệ.
  const totalPages = React.useMemo(
    () => Math.max(1, Math.ceil(safeItems.length / pageSize)),
    [safeItems.length, pageSize]
  );

  // Reset về trang đầu khi điều kiện lọc hoặc tìm kiếm thay đổi.
  React.useEffect(() => {
    setCurrentPage(initialPage);
  }, [initialPage, resetKey]);

  // Chặn trường hợp dữ liệu bị xóa hoặc reload làm trang hiện tại vượt quá tổng số trang.
  React.useEffect(() => {
    setCurrentPage((page) => Math.min(Math.max(page, 1), totalPages));
  }, [totalPages]);

  // Cắt dữ liệu theo trang hiện tại, chỉ thao tác trên mảng đã được chuẩn hóa.
  const paginatedItems = React.useMemo(
    () => safeItems.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [currentPage, safeItems, pageSize]
  );

  return {
    currentPage,
    setCurrentPage,
    totalPages,
    paginatedItems,
  };
};

export default useClampedPagination;
