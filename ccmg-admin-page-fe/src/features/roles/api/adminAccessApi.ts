import { apiFetch, handleResponse } from 'shared/api/apiClient';
import { validateApi } from 'shared/api/validate';
import { permissionKeysSchema, permissionListSchema, roleListSchema } from 'features/roles/api/roleSchemas';

const BASE_URL = '/v1/admin/access';

export type PermissionItem = {
  id: string;
  key: string;
  action: string;
  resource: string;
  group: string;
  description: string;
  isActive: boolean;
};

export type RoleItem = {
  id: string;
  name: string;
  description?: string;
  permissionCount?: number;
};

export type CreateRolePayload = {
  name: string;
  description?: string;
};

export type UpdateRolePayload = {
  name?: string;
  description?: string;
};

export type ReplaceRolePermissionsPayload = {
  permissionKeys: string[];
};

export type ReplaceUserRolesPayload = {
  roleIds: string[];
};

export const fetchPermissions = async (): Promise<PermissionItem[]> => {
  const response = await apiFetch(`${BASE_URL}/permissions`, { method: 'GET' });
  const payload = await handleResponse(response) as { data?: PermissionItem[] };
  return validateApi(permissionListSchema, payload?.data || [], 'access.fetchPermissions') as PermissionItem[];
};

export const fetchRoles = async (): Promise<RoleItem[]> => {
  const response = await apiFetch(`${BASE_URL}/roles`, { method: 'GET' });
  const payload = await handleResponse(response) as { data?: RoleItem[] };
  return validateApi(roleListSchema, payload?.data || [], 'access.fetchRoles') as RoleItem[];
};

export const createRole = async (data: CreateRolePayload): Promise<RoleItem> => {
  const response = await apiFetch(`${BASE_URL}/roles`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  const payload = await handleResponse(response) as { data?: RoleItem };
  return payload?.data as RoleItem;
};

export const updateRole = async (id: string, data: UpdateRolePayload): Promise<RoleItem> => {
  const response = await apiFetch(`${BASE_URL}/roles/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
  const payload = await handleResponse(response) as { data?: RoleItem };
  return payload?.data as RoleItem;
};

export const deleteRole = async (id: string): Promise<boolean> => {
  const response = await apiFetch(`${BASE_URL}/roles/${id}`, { method: 'DELETE' });
  if (response.status === 204 || response.status === 200) return true;
  await handleResponse(response);
  return true;
};

export const getRolePermissions = async (id: string): Promise<string[]> => {
  const response = await apiFetch(`${BASE_URL}/roles/${id}/permissions`, { method: 'GET' });
  const payload = await handleResponse(response) as { data?: { permissions: string[] } };
  return validateApi(permissionKeysSchema, payload?.data?.permissions || [], 'access.getRolePermissions');
};

export const replaceRolePermissions = async (id: string, data: ReplaceRolePermissionsPayload): Promise<unknown> => {
  const response = await apiFetch(`${BASE_URL}/roles/${id}/permissions`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const getUserRoles = async (userId: string): Promise<RoleItem[]> => {
  const response = await apiFetch(`${BASE_URL}/users/${userId}/roles`, { method: 'GET' });
  const payload = await handleResponse(response) as { data?: RoleItem[] };
  return validateApi(roleListSchema, payload?.data || [], 'access.getUserRoles') as RoleItem[];
};

export const replaceUserRoles = async (userId: string, data: ReplaceUserRolesPayload): Promise<unknown> => {
  const response = await apiFetch(`${BASE_URL}/users/${userId}/roles`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const getUserEffectivePermissions = async (userId: string): Promise<PermissionItem[]> => {
  const response = await apiFetch(`${BASE_URL}/users/${userId}/effective-permissions`, { method: 'GET' });
  const payload = await handleResponse(response) as { data?: PermissionItem[] };
  return validateApi(permissionListSchema, payload?.data || [], 'access.getUserEffectivePermissions') as PermissionItem[];
};

export default {
  fetchPermissions,
  fetchRoles,
  createRole,
  updateRole,
  deleteRole,
  replaceRolePermissions,
  getUserRoles,
  replaceUserRoles,
  getUserEffectivePermissions,
};
