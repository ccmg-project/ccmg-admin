import { apiFetch, handleResponse } from 'shared/api/apiClient';
import { validateApi } from 'shared/api/validate';
import { announcementListSchema } from './announcementSchemas';
import type {
  Announcement,
  AnnouncementMutationResponse,
  AnnouncementPayload,
  AnnouncementReorderItem,
} from '../types';

const BASE_URL = '/v1/announcements';

type AnnouncementQueryParams = Record<string, string | number | boolean | null | undefined>;

type DuplicateAnnouncementResult = {
  exists: boolean;
};

const unwrapData = <T>(payload: { data?: T } | T): T => {
  if (payload && typeof payload === 'object' && 'data' in payload) {
    return (payload as { data?: T }).data as T;
  }

  return payload as T;
};

// Loại bỏ field rỗng để backend không validate nhầm chuỗi rỗng như URL hoặc ngày hợp lệ.
const sanitizeAnnouncementPayload = (
  data: Partial<AnnouncementPayload>,
): Partial<AnnouncementPayload> =>
  Object.entries(data).reduce<Partial<AnnouncementPayload>>((payload, [key, value]) => {
    if (value === '') return payload;
    return {
      ...payload,
      [key]: value,
    };
  }, {});

// Chuẩn hóa query string để API list có thể mở rộng filter mà không lặp logic ghép URL.
const toQueryString = (params: AnnouncementQueryParams = {}) => {
  const query = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      query.set(key, String(value));
    }
  });

  return query.toString();
};

export const fetchAnnouncements = async (
  params: AnnouncementQueryParams = {},
): Promise<{ data?: Announcement[] } | Announcement[]> => {
  const queryString = toQueryString(params);
  const url = queryString ? `${BASE_URL}?${queryString}` : BASE_URL;
  const response = await apiFetch(url);
  const payload = await handleResponse(response);
  // Validate the list as a side effect (log-based); the raw payload shape is returned unchanged.
  const list = Array.isArray(payload) ? payload : payload?.data;
  validateApi(announcementListSchema, Array.isArray(list) ? list : [], 'announcements.fetchAnnouncements');
  return payload;
};

export const createAnnouncement = async (
  data: AnnouncementPayload,
): Promise<AnnouncementMutationResponse<Announcement>> => {
  const response = await apiFetch(BASE_URL, {
    method: 'POST',
    body: JSON.stringify(sanitizeAnnouncementPayload(data)),
  });
  return handleResponse(response);
};

export const updateAnnouncement = async (
  id: string,
  data: Partial<AnnouncementPayload>,
): Promise<AnnouncementMutationResponse<Announcement>> => {
  const response = await apiFetch(`${BASE_URL}/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(sanitizeAnnouncementPayload(data)),
  });
  return handleResponse(response);
};

export const reorderAnnouncements = async (
  updates: AnnouncementReorderItem[] = [],
): Promise<AnnouncementMutationResponse> => {
  const response = await apiFetch(`${BASE_URL}/reorder`, {
    method: 'PUT',
    body: JSON.stringify({ updates }),
  });
  return handleResponse(response);
};

export const deleteAnnouncement = async (
  id: string,
): Promise<AnnouncementMutationResponse> => {
  const response = await apiFetch(`${BASE_URL}/${id}`, {
    method: 'DELETE',
  });
  return handleResponse(response);
};

export const checkDuplicateAnnouncement = async (
  title: string,
  excludeId: string | null = null,
): Promise<DuplicateAnnouncementResult> => {
  const query = new URLSearchParams({
    title,
    ...(excludeId ? { excludeId } : {}),
  });
  const response = await apiFetch(`${BASE_URL}/check-duplicate?${query.toString()}`);
  const payload = await handleResponse(response);
  return unwrapData<DuplicateAnnouncementResult>(payload);
};

export default {
  fetchAnnouncements,
  createAnnouncement,
  updateAnnouncement,
  reorderAnnouncements,
  deleteAnnouncement,
  checkDuplicateAnnouncement,
};
