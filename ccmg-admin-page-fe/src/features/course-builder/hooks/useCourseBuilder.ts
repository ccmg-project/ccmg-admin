import {
  useQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { toast } from 'react-toastify';
import courseBuilderApi from '../api/courseBuilderApi';

/**
 * Hook lấy danh sách dự án Course Builder
 * Tự động đồng bộ và lưu cache theo tham số phân trang
 */
export const useGetCourseBuilderProjects = (page: number, limit: number) => {
  return useQuery({
    queryKey: ['course-builder-projects', page, limit],
    queryFn: async () => {
      const response: any = await courseBuilderApi.getAll({ page, limit });
      
      const innerData = response.data?.data || response.data?.items;
      const projectsArray = Array.isArray(innerData) 
        ? innerData 
        : (Array.isArray(response.data) ? response.data : []);
        
      const total = response.data?.pagination?.totalItems 
        || response.data?.meta?.totalItems 
        || response.data?.total 
        || projectsArray.length 
        || 0;

      return { projects: projectsArray, total };
    },
  });
};

/**
 * Hook thực hiện thao tác Xóa dự án
 */
export const useDeleteCourseBuilderProject = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => courseBuilderApi.deleteProject(id),
    onSuccess: () => {
      toast.success('Xóa dự án thành công.');
      queryClient.invalidateQueries({ queryKey: ['course-builder-projects'] });
    },
    onError: (error: any) => {
      console.error('Lỗi khi xóa dự án:', error);
      toast.error(error.response?.data?.message || 'Xóa dự án thất bại. Vui lòng kiểm tra lại quyền.');
    }
  });
};

/**
 * Hook thực hiện thao tác Nhân bản (Clone) dự án
 */
export const useCloneCourseBuilderProject = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, name }: { id: string, name: string }) => courseBuilderApi.cloneProject(id, `${name} (Copy)`),
    onSuccess: () => {
      toast.success('Sao chép dự án thành công.');
      queryClient.invalidateQueries({ queryKey: ['course-builder-projects'] });
    },
    onError: (error: any) => {
      console.error('Lỗi khi sao chép dự án:', error);
      toast.error('Sao chép dự án thất bại.');
    }
  });
};
