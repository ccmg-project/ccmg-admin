// Tập trung toàn bộ React Query key để tránh sai lệch cache giữa các module.
export const QUERY_KEYS = {
  TOPICS: 'topics',
  LESSONS: 'lessons',
  EXAMS: 'exams',
  QUESTIONS: 'questions',
  ESSAYS: 'essays',
  USERS: 'users',
  ANNOUNCEMENTS: 'announcements',
  BANNERS: 'banners',
  VIDEO_ADS: 'video_ads',
  APPROVAL_REQUESTS: 'approval_requests',
  APPROVAL_BATCHES: 'approval_batches',
  DICTIONARIES: 'dictionaries',
  TTS_ABBREVIATIONS: 'tts_abbreviations',
  TOPIC_DETAIL: 'topic_detail',
  QUESTION_DETAIL: 'question',
} as const;

export type QueryKeyName = keyof typeof QUERY_KEYS;
export type QueryKeyValue = (typeof QUERY_KEYS)[QueryKeyName];
