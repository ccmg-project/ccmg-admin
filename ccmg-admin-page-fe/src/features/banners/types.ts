export type BannerStatus = 'active' | 'inactive' | string;

export type BannerItem = {
  id: string;
  title?: string;
  description?: string;
  imageUrl?: string;
  linkUrl?: string;
  status?: BannerStatus;
  position?: string;
  order?: number;
  startDate?: string | number | Date;
  endDate?: string | number | Date;
  [key: string]: unknown;
};

export type BannerSavePayload = {
  id?: string | null;
  formData: FormData;
};

export type BannerApprovalResponse = {
  queued?: boolean;
  message?: string;
  data?: unknown;
  request?: unknown;
};
