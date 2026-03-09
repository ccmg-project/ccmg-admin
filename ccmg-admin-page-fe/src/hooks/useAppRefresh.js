import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';

/**
 * Hook tùy chỉnh để chuẩn hóa logic làm mới (refresh) danh sách trong toàn bộ ứng dụng.
 * Cung cấp khả năng vô hiệu hóa (invalidate) cache đồng nhất và hiển thị thông báo cho người dùng.
 */
const useAppRefresh = () => {
    const queryClient = useQueryClient();

    /**
     * Vô hiệu hóa (invalidate) các query và tùy chọn hiển thị thông báo.
     * Sử dụng hàm này cho các nút "Làm mới" thủ công.
     * @param {Array|string} queryKey - Key của query cần vô hiệu hóa
     * @param {boolean} showToast - Cho biết có hiển thị thông báo "Đã làm mới danh sách" hay không
     */
    const refresh = async (queryKey, showToast = true) => {
        try {
            // Đảm bảo queryKey là một mảng nếu nó chưa phải là mảng
            const key = Array.isArray(queryKey) ? queryKey : [queryKey];

            await queryClient.invalidateQueries({ queryKey: key });

            if (showToast) {
                toast.info("Đã làm mới danh sách");
            }
        } catch (error) {
            console.error("Lỗi khi làm mới:", error);
            // Có thể xử lý thông báo lỗi ở đây, nhưng thông thường việc làm mới không quăng ra lỗi rõ ràng
        }
    };

    /**
     * Vô hiệu hóa ngầm dùng cho các thao tác thay đổi dữ liệu (Create/Update/Delete).
     * Không hiển thị thông báo "Làm mới", nhưng đảm bảo dữ liệu luôn được cập nhật mới nhất.
     * @param {Array|string} queryKey - Key của query cần vô hiệu hóa
     */
    const invalidate = async (queryKey) => {
        const key = Array.isArray(queryKey) ? queryKey : [queryKey];
        await queryClient.invalidateQueries({ queryKey: key });
    };

    return { refresh, invalidate };
};

export default useAppRefresh;
