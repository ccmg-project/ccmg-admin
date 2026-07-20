import { z } from 'zod';

// Validate API responses at the backend trust boundary while keeping existing admin flows tolerant.
// By default validation errors are logged and the original value is returned. Use strict mode only
// for security-critical responses where malformed data must stop the flow.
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
