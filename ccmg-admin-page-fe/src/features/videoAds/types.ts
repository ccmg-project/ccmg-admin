export type VideoAdStatus = 'active' | 'inactive' | string;

export type VideoAdItem = {
  id: string;
  title?: string;
  description?: string;
  videoUrl?: string;
  linkUrl?: string;
  status?: VideoAdStatus;
  position?: string;
  order?: number;
  startDate?: string | number | Date;
  endDate?: string | number | Date;
  [key: string]: unknown;
};

export type VideoAdSavePayload = {
  id?: string | null;
  formData: FormData;
};

export type VideoAdApprovalResponse = {
  queued?: boolean;
  message?: string;
  data?: unknown;
  request?: unknown;
};
