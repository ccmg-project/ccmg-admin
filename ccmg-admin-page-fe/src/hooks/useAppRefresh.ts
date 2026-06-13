import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { toast } from 'react-toastify';

type RefreshQueryKey = QueryKey | string;

// Chuẩn hóa query key để tương thích cả cách gọi cũ bằng string và cách gọi chuẩn bằng array.
const normalizeQueryKey = (queryKey: RefreshQueryKey): QueryKey => (
  Array.isArray(queryKey) ? queryKey : [queryKey]
);

// Chuẩn hóa logic refresh/invalidate cache để các màn hình danh sách xử lý thống nhất.
const useAppRefresh = () => {
  const queryClient = useQueryClient();

  // Dùng cho thao tác làm mới thủ công, có thể hiển thị toast phản hồi cho người dùng.
  const refresh = async (queryKey: RefreshQueryKey, showToast = true) => {
    try {
      await queryClient.invalidateQueries({ queryKey: normalizeQueryKey(queryKey) });

      if (showToast) {
        toast.info('Đã làm mới danh sách');
      }
    } catch (error) {
      // Refresh không chặn luồng chính, nhưng vẫn ghi log để phục vụ debug khi cache lỗi.
      console.error('Lỗi khi làm mới:', error);
    }
  };

  // Dùng sau create/update/delete để đồng bộ dữ liệu ngầm mà không gây nhiễu bằng toast.
  const invalidate = async (queryKey: RefreshQueryKey) => {
    await queryClient.invalidateQueries({ queryKey: normalizeQueryKey(queryKey) });
  };

  return { refresh, invalidate };
};

export default useAppRefresh;
