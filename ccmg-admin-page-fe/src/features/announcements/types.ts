export type AnnouncementType = 'exam' | 'news' | 'system';

export type AnnouncementStatus = 'active' | 'inactive';

export type Announcement = {
  id: string;
  _id?: string;
  title: string;
  targetUrl: string;
  coverUrl?: string;
  type: AnnouncementType;
  status: AnnouncementStatus;
  effectiveStatus?: boolean;
  startDate?: string | null;
  endDate?: string | null;
  order?: number;
};

export type AnnouncementFormValues = {
  title: string;
  targetUrl: string;
  type: AnnouncementType | '';
  status: AnnouncementStatus;
  startDate: string;
  endDate?: string | null;
  isForever: boolean;
};

export type AnnouncementPayload = {
  title: string;
  targetUrl: string;
  type: AnnouncementType;
  status: AnnouncementStatus;
  startDate: string;
  endDate: string | null;
  order: number;
};

export type AnnouncementReorderItem = {
  id: string;
  order: number;
};

export type AnnouncementMutationResponse<T = unknown> = {
  queued?: boolean;
  message?: string;
  data?: T;
  request?: unknown;
};

export type AnnouncementFilter = 'all' | 'active' | 'hidden';
