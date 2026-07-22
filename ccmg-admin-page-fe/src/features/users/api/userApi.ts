import { apiFetch, handleResponse } from 'shared/api/apiClient';
import { validateApi } from 'shared/api/validate';
import { rawUserListSchema } from './userSchemas';
import type { UserGender, UserItem, UserListResponse, UserStatus } from '../types';

const BASE_URL = '/v1/admin/users';

const GENDER_LABELS: Record<UserGender, string> = {
  male: 'Nam',
  female: 'Nữ',
  other: 'Khác',
};

type UserQueryParams = {
  page?: number;
  limit?: number;
  search?: string;
  platform?: string;
};

const normalizeGender = (value: unknown): UserGender => {
  const normalizedGender = String(value || '').trim().toLowerCase();
  return ['male', 'female', 'other'].includes(normalizedGender)
    ? normalizedGender as UserGender
    : 'other';
};

const normalizeStatus = (status: unknown): UserStatus => (status === 'inactive' ? 'inactive' : 'active');

// Chuẩn hóa dữ liệu user tại một điểm duy nhất để các màn hình không tự xử lý lại từng field.
export const normalizeUserData = (rawUser: Partial<UserItem> = {}): UserItem => {
  const gender = normalizeGender(rawUser.gender);
  const status = normalizeStatus(rawUser.status);

  return {
    ...rawUser,
    id: String(rawUser.id || ''),
    name: rawUser.name || '',
    email: rawUser.email || '',
    phoneNumber: rawUser.phoneNumber || '',
    gender,
    genderLabel: GENDER_LABELS[gender],
    provider: rawUser.provider || 'email',
    status,
  };
};

const buildQueryString = (params: UserQueryParams = {}) => {
  const sanitizedParams = Object.entries(params).reduce<Record<string, string>>((result, [key, value]) => {
    if (value === undefined || value === null || value === '') return result;
    result[key] = String(value);
    return result;
  }, {});

  return new URLSearchParams(sanitizedParams).toString();
};

export const fetchUsers = async (params: UserQueryParams = {}): Promise<UserListResponse> => {
  const queryString = buildQueryString(params);
  const url = queryString ? `${BASE_URL}?${queryString}` : BASE_URL;

  const response = await apiFetch(url, { method: 'GET' });
  const payload = await handleResponse(response) as UserListResponse & {
    meta?: {
      pagination?: UserListResponse['pagination'];
      summary?: UserListResponse['summary'];
    };
  };

  const rawUsers = validateApi(
    rawUserListSchema,
    Array.isArray(payload?.data) ? payload.data : [],
    'users.fetchUsers',
  );

  return {
    pagination: payload?.pagination || payload?.meta?.pagination,
    summary: payload?.summary || payload?.meta?.summary,
    data: rawUsers.map((user) => normalizeUserData(user as Partial<UserItem>)),
  };
};

export const getUser = async (id: string): Promise<UserItem> => {
  const response = await apiFetch(`${BASE_URL}/${id}`, { method: 'GET' });
  const payload = await handleResponse(response) as { data?: Partial<UserItem> } & Partial<UserItem>;
  return normalizeUserData(payload?.data || payload);
};

export const updateUser = async (id: string, data: Partial<UserItem>): Promise<UserItem> => {
  const response = await apiFetch(`${BASE_URL}/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  const payload = await handleResponse(response) as { data?: Partial<UserItem> } & Partial<UserItem>;
  return normalizeUserData(payload?.data || payload);
};

export const deleteUser = async (id: string): Promise<boolean | unknown> => {
  const response = await apiFetch(`${BASE_URL}/${id}`, { method: 'DELETE' });
  if (response.status === 204) return true;
  return handleResponse(response);
};

export default {
  fetchUsers,
  getUser,
  updateUser,
  deleteUser,
};
