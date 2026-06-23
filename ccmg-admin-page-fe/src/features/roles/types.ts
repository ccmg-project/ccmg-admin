export type RoleItem = {
  id: string;
  name: string;
  description?: string;
  permissionCount?: number;
  isSystem?: boolean;
};

export type PermissionItem = {
  id: string;
  key: string;
  action: string;
  resource: string;
  group: string;
  description: string;
};

export type RoleFormValues = {
  name: string;
  description?: string;
};
