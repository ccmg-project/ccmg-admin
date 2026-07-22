import { z } from 'zod';
import { idSchema } from 'shared/api/schemas';

// Dictionary + TTS-abbreviation trust boundary. Permissive passthrough with optional fields so
// backend shape drift is logged, not fatal (see shared/api/validate.ts).

export const dictionaryTranslationSchema = z
  .object({
    term: z.string().optional(),
    definition: z.string().optional(),
  })
  .passthrough();

export const dictionaryItemSchema = z
  .object({
    id: idSchema.optional(),
    _id: idSchema.optional(),
    translations: z.record(dictionaryTranslationSchema).optional(),
    autoAnnotateEnabled: z.boolean().optional(),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
  })
  .passthrough();

export const dictionaryListSchema = z.array(dictionaryItemSchema);

export const ttsAbbreviationItemSchema = z
  .object({
    id: idSchema.optional(),
    _id: idSchema.optional(),
    abbreviation: z.string().optional(),
    expansion: z.string().optional(),
    definition: z.string().optional(),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
  })
  .passthrough();

export const ttsAbbreviationListSchema = z.array(ttsAbbreviationItemSchema);
