import { useState, useEffect, RefObject } from 'react';

/**
 * Hook tùy chỉnh để tự động tính toán tỷ lệ thu phóng (scale) của một element
 * sao cho nó vừa vặn bên trong container chứa nó.
 * 
 * @param containerRef Reference đến thẻ bao ngoài (wrapper container)
 * @param targetWidth Kích thước gốc mà element mong muốn (vd: 1280px cho desktop)
 * @param padding Khoảng cách an toàn hai bên để element không dính sát viền (mặc định 60px)
 * @returns scale Giá trị scale từ 0 đến 1
 */
export function useAutoScale(
  containerRef: RefObject<HTMLDivElement>,
  targetWidth: number,
  padding: number = 60
) {
  const [scale, setScale] = useState(1);

  useEffect(() => {
    // Nếu không có container ref thì không thực hiện gì cả
    if (!containerRef.current) return;

    // Sử dụng ResizeObserver để lắng nghe sự thay đổi kích thước của container
    const observer = new ResizeObserver((entries) => {
      for (let entry of entries) {
        const { width } = entry.contentRect;
        
        // Tính toán không gian thực tế còn trống sau khi trừ đi padding
        const availableWidth = width - padding;
        
        // Tính tỷ lệ scale. Dùng Math.min để đảm bảo tỷ lệ tối đa là 1 (chỉ thu nhỏ, không phóng to)
        const newScale = Math.min(1, availableWidth / targetWidth);
        
        setScale(newScale);
      }
    });

    observer.observe(containerRef.current);

    // Dọn dẹp observer khi component unmount để tránh rò rỉ bộ nhớ
    return () => observer.disconnect();
  }, [containerRef, targetWidth, padding]);

  return scale;
}
