import { useCallback, useState } from 'react';
import useDebounce from './useDebounce';

type SearchChangeEvent = React.ChangeEvent<HTMLInputElement> | {
  target: {
    value: string;
  };
};

// Chuẩn hóa state tìm kiếm có debounce để các màn hình danh sách dùng cùng một API.
const useSearch = (initialValue = '', delay = 300) => {
  const [searchTerm, setSearchTerm] = useState(initialValue);
  const debouncedSearchTerm = useDebounce(searchTerm, delay);

  // Nhận cả event thật của input và event giả từ component dùng chung.
  const handleSearchChange = useCallback((event: SearchChangeEvent) => {
    setSearchTerm(event.target.value);
  }, []);

  // Xóa nhanh từ khóa, đồng thời để debounced value tự đồng bộ theo hook debounce.
  const clearSearch = useCallback(() => {
    setSearchTerm('');
  }, []);

  return {
    searchTerm,
    debouncedSearchTerm,
    setSearchTerm,
    handleSearchChange,
    clearSearch,
  };
};

export default useSearch;
