import { afterEach, describe, expect, it, vi } from 'vitest';
import { getAppConfig, getCdnBaseUrl } from './runtimeConfig';

afterEach(() => {
  delete window.__APP_CONFIG__;
  vi.unstubAllEnvs();
});

describe('runtimeConfig', () => {
  it('prefers the runtime window.__APP_CONFIG__ value over the build-time env', () => {
    vi.stubEnv('VITE_API_URL', 'https://build.example');
    window.__APP_CONFIG__ = { VITE_API_URL: 'https://runtime.example' };
    expect(getAppConfig('VITE_API_URL')).toBe('https://runtime.example');
  });

  it('falls back to import.meta.env when the runtime value is empty/whitespace', () => {
    vi.stubEnv('VITE_API_URL', 'https://build.example');
    window.__APP_CONFIG__ = { VITE_API_URL: '   ' };
    expect(getAppConfig('VITE_API_URL')).toBe('https://build.example');
  });

  it('returns the provided fallback when neither runtime nor build value is set', () => {
    vi.stubEnv('VITE_SYSTEM_DOMAIN', '');
    expect(getAppConfig('VITE_SYSTEM_DOMAIN', 'default.example')).toBe('default.example');
  });

  it('trims trailing slashes from the CDN base URL', () => {
    window.__APP_CONFIG__ = { VITE_AWS_S3_CDN_URL: 'https://cdn.example.com///' };
    expect(getCdnBaseUrl()).toBe('https://cdn.example.com');
  });
});
