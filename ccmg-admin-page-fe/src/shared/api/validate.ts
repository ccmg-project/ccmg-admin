import { z } from 'zod';

// Runtime validation at the backend trust boundary (Constitution II): data from the API is parsed
// against a zod schema rather than trusted on static types alone.
//
// Default posture is LOG-AND-PASS — a schema mismatch is logged (observable) but the value is still
// returned, so a schema that lags a backend change cannot break a valid flow. Pass { strict: true }
// at security-critical boundaries (auth/identity) to REJECT malformed payloads by throwing.
export type ValidateOptions = { strict?: boolean };

export function validateApi<T>(
  schema: z.ZodType<T>,
  value: unknown,
  context: string,
  options: ValidateOptions = {},
): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;

  console.error(`[api-validation] ${context}: response failed schema validation`, result.error.issues);

  if (options.strict) {
    const error = new Error(`Invalid API response at ${context}`) as Error & { issues?: unknown };
    error.issues = result.error.issues;
    throw error;
  }

  return value as T;
}
