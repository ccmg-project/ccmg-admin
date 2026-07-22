import { z } from 'zod';

// User trust boundary. Permissive passthrough (the client normalizes fields via normalizeUserData);
// validation asserts the raw payload is an object/array of the expected shape and logs drift.
export const rawUserSchema = z
  .object({
    id: z.union([z.string(), z.number()]).optional(),
    name: z.string().optional(),
    email: z.string().optional(),
    phoneNumber: z.string().optional(),
    gender: z.unknown().optional(),
    status: z.unknown().optional(),
    provider: z.string().optional(),
  })
  .passthrough();

export const rawUserListSchema = z.array(rawUserSchema);
