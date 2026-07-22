/// <reference types="vite/client" />

// Build-time env (Vite exposes only VITE_*-prefixed vars via import.meta.env).
interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_COURSE_ID_CO_SO?: string;
  readonly VITE_COURSE_ID_CHUYEN_MON?: string;
  readonly VITE_AWS_S3_CDN_URL?: string;
  readonly VITE_SYSTEM_DOMAIN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

// Runtime config injected before the app module loads (see public/env-config.js + docker-entrypoint.sh).
interface Window {
  __APP_CONFIG__?: Partial<Record<keyof ImportMetaEnv, string>>;
}
