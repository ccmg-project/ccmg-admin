type RuntimeConfig = {
  REACT_APP_API_URL?: string;
  REACT_APP_COURSE_ID_CO_SO?: string;
  REACT_APP_COURSE_ID_CHUYEN_MON?: string;
  REACT_APP_AWS_S3_CDN_URL?: string;
  REACT_APP_SYSTEM_DOMAIN?: string;
};

const getWindowConfig = (): RuntimeConfig => {
  if (typeof window === 'undefined') return {};
  return ((window as any).__APP_CONFIG__ || {}) as RuntimeConfig;
};

export const getAppConfig = (key: keyof RuntimeConfig, fallback = '') => {
  const runtimeValue = String(getWindowConfig()[key] || '').trim();
  if (runtimeValue) return runtimeValue;

  const buildValue = String(process.env[key] || '').trim();
  return buildValue || fallback;
};

export const getCdnBaseUrl = () => getAppConfig('REACT_APP_AWS_S3_CDN_URL').replace(/\/+$/g, '');
