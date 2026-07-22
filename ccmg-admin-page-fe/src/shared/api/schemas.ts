import { z } from 'zod';

// Shared building blocks for API response validation (see validate.ts).

export const paginationSchema = z
  .object({
    page: z.number().optional(),
    limit: z.number().optional(),
    total: z.number().optional(),
    totalPages: z.number().optional(),
  })
  .partial();

// The standard response envelope: { message?, data?, meta?, pagination? }.
// `data` is validated against the caller's schema; unknown extra keys are allowed (passthrough)
// so backend additions never spuriously fail validation.
export const envelope = <T extends z.ZodTypeAny>(dataSchema: T) =>
  z
    .object({
      message: z.string().optional(),
      data: dataSchema.optional(),
      meta: paginationSchema.optional(),
      pagination: paginationSchema.optional(),
    })
    .passthrough();

// A backend id may arrive as a string (Mongo ObjectId) or number.
export const idSchema = z.union([z.string(), z.number()]);
