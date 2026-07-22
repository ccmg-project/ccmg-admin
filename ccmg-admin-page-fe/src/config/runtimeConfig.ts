type RuntimeConfig = {
  VITE_API_URL?: string;
  VITE_COURSE_ID_CO_SO?: string;
  VITE_COURSE_ID_CHUYEN_MON?: string;
  VITE_AWS_S3_CDN_URL?: string;
  VITE_SYSTEM_DOMAIN?: string;
};

const getWindowConfig = (): RuntimeConfig => {
  if (typeof window === 'undefined') return {};
  return (window.__APP_CONFIG__ || {}) as RuntimeConfig;
};

// Runtime config (window.__APP_CONFIG__, injected at serve time) is authoritative and can change
// without a rebuild; the build-time value (Vite's import.meta.env.VITE_*) is the fallback.
export const getAppConfig = (key: keyof RuntimeConfig, fallback = ''): string => {
  const runtimeValue = String(getWindowConfig()[key] || '').trim();
  if (runtimeValue) return runtimeValue;

  const buildValue = String(import.meta.env[key] || '').trim();
  return buildValue || fallback;
};

export const getCdnBaseUrl = (): string => getAppConfig('VITE_AWS_S3_CDN_URL').replace(/\/+$/g, '');
