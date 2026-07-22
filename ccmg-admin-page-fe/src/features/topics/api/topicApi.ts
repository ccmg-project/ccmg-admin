import { apiFetch, handleResponse } from 'shared/api/apiClient';
import { validateApi } from 'shared/api/validate';
import { lessonApiListSchema, topicApiListSchema } from './topicSchemas';
import type {
  DuplicateTopicResult,
  Lesson,
  LessonFormValues,
  Topic,
  TopicFormValues,
} from '../types';

type ApiRecord = Record<string, unknown>;

const buildTopicBaseUrl = (category: string) =>
  `/v1/categories/${encodeURIComponent(category)}/topics`;

const buildLessonBaseUrl = (category: string, topicId: string) =>
  `${buildTopicBaseUrl(category)}/${encodeURIComponent(topicId)}/lessons`;

const unwrapData = <T>(payload: unknown): T => {
  if (payload && typeof payload === 'object' && 'data' in payload) {
    return (payload as { data?: T }).data as T;
  }

  return payload as T;
};

// Chuẩn hóa dữ liệu chủ đề để component không phụ thuộc trực tiếp vào tên field của backend.
const normalizeTopic = (topic: ApiRecord = {}, fallbackCategory = ''): Topic => ({
  ...topic,
  id: String(topic.id || topic._id || ''),
  category: String(topic.category || fallbackCategory),
  topicName: String(topic.topicName || topic.name || ''),
  description: String(topic.description || ''),
});

// Chuẩn hóa dữ liệu bài học và đảm bảo field hiển thị luôn có giá trị mặc định.
const normalizeLesson = (lesson: ApiRecord = {}): Lesson => ({
  ...lesson,
  id: String(lesson.id || lesson._id || ''),
  lessonName: String(lesson.lessonName || lesson.name || ''),
  description: String(lesson.description || ''),
  content: String(lesson.content || ''),
  imageUrl: String(lesson.imageUrl || ''),
  order: Number.isFinite(Number(lesson.order)) ? Number(lesson.order) : 0,
});

// Hỗ trợ nhiều dạng response danh sách để FE tương thích API phân trang mới và response cũ.
const normalizeList = (payload: unknown): ApiRecord[] => {
  const data = unwrapData<ApiRecord | ApiRecord[]>(payload);
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.data)) return data.data;
  return [];
};

// Gom toàn bộ trang dữ liệu với limit hợp lệ của backend để giao diện hiện đủ danh sách.
const fetchPaginatedList = async (baseUrl: string): Promise<ApiRecord[]> => {
  const items: ApiRecord[] = [];
  let page = 1;
  let totalPages = 1;

  do {
    const query = new URLSearchParams({
      page: String(page),
      limit: '100',
    });
    const response = await apiFetch(`${baseUrl}?${query.toString()}`);
    const payload = await handleResponse(response);
    const data = unwrapData<ApiRecord>(payload);

    items.push(...normalizeList(payload));
    totalPages = Number(data?.totalPages || 1);
    page += 1;
  } while (page <= totalPages);

  return items;
};

export const getTopics = async (category: string): Promise<Topic[]> => {
  const topics = await fetchPaginatedList(buildTopicBaseUrl(category));
  // Validate raw items as a side effect (log-based); the client normalizes via normalizeTopic.
  validateApi(topicApiListSchema, topics, 'topics.getTopics');
  return topics.map((topic) => normalizeTopic(topic, category));
};

export const getTopic = async (category: string, topicId: string): Promise<Topic> => {
  const response = await apiFetch(`${buildTopicBaseUrl(category)}/${encodeURIComponent(topicId)}`);
  const payload = await handleResponse(response);
  const raw = unwrapData<ApiRecord>(payload);
  validateApi(topicApiListSchema.element, raw ?? {}, 'topics.getTopic');
  return normalizeTopic(raw, category);
};

export const createTopic = async (
  category: string,
  data: TopicFormValues,
): Promise<Topic> => {
  const response = await apiFetch(buildTopicBaseUrl(category), {
    method: 'POST',
    body: JSON.stringify({
      topicName: data.topicName,
      description: data.description,
    }),
  });
  const payload = await handleResponse(response);
  return normalizeTopic(unwrapData<ApiRecord>(payload), category);
};

export const updateTopic = async (
  category: string,
  topicId: string,
  data: TopicFormValues,
): Promise<Topic> => {
  const response = await apiFetch(`${buildTopicBaseUrl(category)}/${encodeURIComponent(topicId)}`, {
    method: 'PUT',
    body: JSON.stringify({
      topicName: data.topicName,
      description: data.description,
    }),
  });
  const payload = await handleResponse(response);
  return normalizeTopic(unwrapData<ApiRecord>(payload), category);
};

export const deleteTopic = async (category: string, topicId: string) => {
  const response = await apiFetch(`${buildTopicBaseUrl(category)}/${encodeURIComponent(topicId)}`, {
    method: 'DELETE',
  });
  return handleResponse(response);
};

export const checkDuplicateTopic = async (
  category: string,
  topicName: string,
  excludeId: string | null = null,
): Promise<DuplicateTopicResult> => {
  const query = new URLSearchParams({
    name: topicName,
    ...(excludeId ? { excludeId } : {}),
  });
  const response = await apiFetch(`${buildTopicBaseUrl(category)}/check-duplicate?${query.toString()}`);
  const payload = await handleResponse(response);
  return unwrapData<DuplicateTopicResult>(payload);
};

export const getLessons = async (category: string, topicId: string): Promise<Lesson[]> => {
  const lessons = await fetchPaginatedList(buildLessonBaseUrl(category, topicId));
  // Validate raw items as a side effect (log-based); the client normalizes via normalizeLesson.
  validateApi(lessonApiListSchema, lessons, 'topics.getLessons');
  return lessons.map(normalizeLesson);
};

export const getLesson = async (
  category: string,
  topicId: string,
  lessonId: string,
): Promise<Lesson> => {
  const response = await apiFetch(`${buildLessonBaseUrl(category, topicId)}/${encodeURIComponent(lessonId)}`);
  const payload = await handleResponse(response);
  const raw = unwrapData<ApiRecord>(payload);
  validateApi(lessonApiListSchema.element, raw ?? {}, 'topics.getLesson');
  return normalizeLesson(raw);
};

export const createLesson = async (
  category: string,
  topicId: string,
  data: LessonFormValues,
): Promise<Lesson> => {
  const response = await apiFetch(buildLessonBaseUrl(category, topicId), {
    method: 'POST',
    body: JSON.stringify(data),
  });
  const payload = await handleResponse(response);
  return normalizeLesson(unwrapData<ApiRecord>(payload));
};

export const updateLesson = async (
  category: string,
  topicId: string,
  lessonId: string,
  data: LessonFormValues,
): Promise<Lesson> => {
  const response = await apiFetch(`${buildLessonBaseUrl(category, topicId)}/${encodeURIComponent(lessonId)}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  const payload = await handleResponse(response);
  return normalizeLesson(unwrapData<ApiRecord>(payload));
};

export const deleteLesson = async (category: string, topicId: string, lessonId: string) => {
  const response = await apiFetch(`${buildLessonBaseUrl(category, topicId)}/${encodeURIComponent(lessonId)}`, {
    method: 'DELETE',
  });
  return handleResponse(response);
};

export default {
  getTopics,
  getTopic,
  createTopic,
  updateTopic,
  deleteTopic,
  getLessons,
  getLesson,
  createLesson,
  updateLesson,
  deleteLesson,
  checkDuplicateTopic,
};
