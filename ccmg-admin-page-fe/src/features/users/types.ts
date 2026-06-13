import type React from 'react';

export type UserGender = 'male' | 'female' | 'other';
export type UserStatus = 'active' | 'inactive';
export type UserPlatformFilter = 'all' | 'zalo' | 'flutter';

export type UserItem = {
  id: string;
  name?: string;
  email?: string;
  phoneNumber?: string;
  bod?: string | null;
  gender?: UserGender;
  genderLabel?: string;
  provider?: string;
  status?: UserStatus;
  avatarColor?: string;
};

export type UserPagination = {
  total: number;
  page: number;
  limit: number;
};

export type UserSummary = {
  total: number;
  active: number;
  inactive: number;
};

export type UserListResponse = {
  data?: UserItem[];
  pagination?: UserPagination;
  summary?: UserSummary;
};

export type UserStatsColor = 'primary' | 'success' | 'secondary';

export type UserStatsItem = {
  label: string;
  value: number;
  color: UserStatsColor;
  icon: React.ReactNode;
};

export type UserFormValues = {
  name: string;
  email: string;
  phoneNumber: string;
  bod: string | null;
  gender: UserGender;
  status: UserStatus;
  provider: string;
};
