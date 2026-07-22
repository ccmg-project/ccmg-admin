import { z } from 'zod';
import { idSchema } from 'shared/api/schemas';

// Announcements trust boundary. Permissive passthrough with optional fields so backend shape drift
// is logged, not fatal (see shared/api/validate.ts).

export const announcementItemSchema = z
  .object({
    id: idSchema.optional(),
    _id: idSchema.optional(),
    title: z.string().optional(),
    targetUrl: z.string().optional(),
    coverUrl: z.string().optional(),
    type: z.string().optional(),
    status: z.string().optional(),
    effectiveStatus: z.boolean().optional(),
    startDate: z.string().nullable().optional(),
    endDate: z.string().nullable().optional(),
    order: z.number().optional(),
  })
  .passthrough();

export const announcementListSchema = z.array(announcementItemSchema);
