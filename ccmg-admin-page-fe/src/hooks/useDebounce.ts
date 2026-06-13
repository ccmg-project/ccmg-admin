import { useEffect, useState } from 'react';

// Trì hoãn giá trị đầu vào để giảm tần suất gọi API hoặc xử lý nặng khi người dùng nhập liệu.
const useDebounce = <T,>(value: T, delay = 300): T => {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const handler = window.setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    // Hủy timeout cũ khi value hoặc delay đổi để chỉ giữ lần cập nhật mới nhất.
    return () => {
      window.clearTimeout(handler);
    };
  }, [delay, value]);

  return debouncedValue;
};

export default useDebounce;
