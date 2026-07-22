import { z } from 'zod';

// Access-control trust boundary (roles/permissions drive authz UI). Permissive passthrough so
// backend additions log rather than fail; known security-relevant fields are type-asserted.

export const permissionItemSchema = z
  .object({
    id: z.string().optional(),
    key: z.string().optional(),
    action: z.string().optional(),
    resource: z.string().optional(),
    group: z.string().optional(),
    description: z.string().optional(),
    isActive: z.boolean().optional(),
  })
  .passthrough();

export const roleItemSchema = z
  .object({
    id: z.string().optional(),
    name: z.string().optional(),
    description: z.string().optional(),
    permissionCount: z.number().optional(),
  })
  .passthrough();

export const permissionListSchema = z.array(permissionItemSchema);
export const roleListSchema = z.array(roleItemSchema);
export const permissionKeysSchema = z.array(z.string());
