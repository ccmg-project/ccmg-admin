import { z } from 'zod';

// Ranking-config trust boundary. Permissive passthrough with optional fields so backend shape drift
// is logged, not fatal (see shared/api/validate.ts).

export const rankingTierSchema = z
  .object({
    code: z.string().optional(),
    name: z.string().optional(),
    threshold: z.number().optional(),
    order: z.number().optional(),
  })
  .passthrough();

export const rankingPointRulesSchema = z
  .object({
    dailyLogin: z.number().optional(),
    videoLessonComplete: z.number().optional(),
    interactiveLessonComplete: z.number().optional(),
    correctQuestion: z.number().optional(),
    mockExamMilestones: z.record(z.number()).optional(),
    miniGameComplete: z.number().optional(),
    miniGameFirstCompletionBonus: z.number().optional(),
    miniGamePerfectBonus: z.number().optional(),
    learningStreak: z.record(z.number()).optional(),
  })
  .passthrough();

export const rankingConfigSchema = z
  .object({
    tiers: z.array(rankingTierSchema).optional(),
    dailyPointCap: z.number().optional(),
    pointRules: rankingPointRulesSchema.optional(),
  })
  .passthrough();
