import { z } from 'zod';
import { envelope, idSchema } from 'shared/api/schemas';

// Auth/identity trust boundary. Schemas are permissive (passthrough + optional fields) so backend
// shape drift is logged, not fatal, while still asserting the security-relevant fields are the
// expected types when present (see shared/api/validate.ts).

export const authTokensSchema = z
  .object({
    accessToken: z.string().optional(),
    refreshToken: z.string().optional(),
  })
  .passthrough();

export const adminUserSchema = z
  .object({
    id: idSchema.optional(),
    _id: idSchema.optional(),
    username: z.string().optional(),
    email: z.string().optional(),
    role: z.unknown().optional(),
    permissions: z.array(z.unknown()).optional(),
  })
  .passthrough();

export const loginResponseSchema = envelope(
  z
    .object({
      tokens: authTokensSchema.optional(),
      user: adminUserSchema.optional(),
    })
    .passthrough(),
).extend({
  // Some endpoints put tokens at the envelope root rather than under data.
  tokens: authTokensSchema.optional(),
});

export type AdminUser = z.infer<typeof adminUserSchema>;
