import { z } from 'zod';

// Shared building blocks for API response validation.
export const paginationSchema = z
  .object({
    page: z.number().optional(),
    limit: z.number().optional(),
    total: z.number().optional(),
    totalPages: z.number().optional(),
  })
  .partial();

// Standard API response envelope. Unknown keys are allowed so backend additions do not break valid flows.
export const envelope = <T extends z.ZodTypeAny>(dataSchema: T) =>
  z
    .object({
      message: z.string().optional(),
      data: dataSchema.optional(),
      meta: paginationSchema.optional(),
      pagination: paginationSchema.optional(),
    })
    .passthrough();

// Backend ids can arrive as Mongo ObjectId strings or numeric ids.
export const idSchema = z.union([z.string(), z.number()]);
