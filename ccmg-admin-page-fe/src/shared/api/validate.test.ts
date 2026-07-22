import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { validateApi } from './validate';

const schema = z.object({ id: z.string(), name: z.string() });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('validateApi (API trust-boundary validation)', () => {
  it('returns the parsed data for a valid payload', () => {
    const value = { id: 'a1', name: 'ok' };
    expect(validateApi(schema, value, 'test.valid')).toEqual(value);
  });

  it('logs and passes the value through on a malformed payload (default, non-strict)', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const bad = { id: 123, name: 'x' } as unknown;
    // Default posture: do not break the flow — return the value, but surface the mismatch.
    expect(validateApi(schema, bad, 'test.invalid')).toBe(bad);
    expect(spy).toHaveBeenCalledWith(
      expect.stringContaining('test.invalid'),
      expect.anything(),
    );
  });

  it('throws on a malformed payload when strict', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => validateApi(schema, { id: 1 }, 'test.strict', { strict: true })).toThrow(
      /Invalid API response at test\.strict/,
    );
  });
});
