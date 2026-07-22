import {
  useQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { toast } from 'react-toastify';
import courseBuilderApi from '../api/courseBuilderApi';
import type {
  ApiErrorLike,
  CourseBuilderListResponse,
  CourseBuilderProject,
} from '../components/EditorCore/types';

const getApiErrorMessage = (error: unknown, fallback: string) => {
  const errorLike = error as ApiErrorLike;
  return errorLike?.response?.data?.message || errorLike?.message || fallback;
};

const isProjectRecord = (value: unknown): value is Record<string, unknown> => (
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)
);

const normalizeProject = (project: Record<string, unknown>): CourseBuilderProject => ({
  ...project,
  _id: String(project._id || project.id || ''),
  id: typeof project.id === 'string' ? project.id : undefined,
  name: String(project.name || ''),
  subdomain: typeof project.subdomain === 'string' ? project.subdomain : undefined,
  status: ['draft', 'published', 'archived'].includes(String(project.status))
    ? project.status as CourseBuilderProject['status']
    : 'draft',
  createdBy: isProjectRecord(project.createdBy)
    ? {
        _id: String(project.createdBy._id || ''),
        name: String(project.createdBy.name || ''),
        email: String(project.createdBy.email || ''),
      }
    : undefined,
  createdAt: String(project.createdAt || ''),
  updatedAt: String(project.updatedAt || ''),
});

/**
 * Hook lấy danh sách dự án Course Builder
 * Tự động đồng bộ và lưu cache theo tham số phân trang
 */
export const useGetCourseBuilderProjects = (page: number, limit: number) => {
  return useQuery({
    queryKey: ['course-builder-projects', page, limit],
    queryFn: async () => {
      const response = await courseBuilderApi.getAll({ page, limit }) as CourseBuilderListResponse;
      const responseData = response.data;
      const innerData = Array.isArray(responseData)
        ? responseData
        : responseData?.data || responseData?.items;
      const projectsArray = Array.isArray(innerData)
        ? innerData.filter(isProjectRecord).map(normalizeProject)
        : [];

      const total = !Array.isArray(responseData)
        ? responseData?.pagination?.totalItems
        || responseData?.meta?.totalItems
        || responseData?.total
        || projectsArray.length
        || 0
        : projectsArray.length;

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
    onError: (error: unknown) => {
      console.error('Lỗi khi xóa dự án:', error);
      toast.error(getApiErrorMessage(error, 'Xóa dự án thất bại. Vui lòng kiểm tra lại quyền.'));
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
    onError: (error: unknown) => {
      console.error('Lỗi khi sao chép dự án:', error);
      toast.error('Sao chép dự án thất bại.');
    }
  });
};
