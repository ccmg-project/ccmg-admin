import { z } from 'zod';
import { idSchema } from 'shared/api/schemas';

// Banners trust boundary. Permissive passthrough with optional fields so backend shape drift is
// logged, not fatal (see shared/api/validate.ts).

export const bannerItemSchema = z
  .object({
    id: idSchema.optional(),
    _id: idSchema.optional(),
    title: z.string().optional(),
    description: z.string().optional(),
    imageUrl: z.string().optional(),
    linkUrl: z.string().optional(),
    status: z.string().optional(),
    position: z.string().optional(),
    order: z.number().optional(),
    startDate: z.union([z.string(), z.number()]).optional(),
    endDate: z.union([z.string(), z.number()]).optional(),
  })
  .passthrough();

export const bannerListSchema = z.array(bannerItemSchema);
