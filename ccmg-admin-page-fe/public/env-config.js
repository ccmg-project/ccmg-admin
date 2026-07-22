// Runtime configuration, loaded before the app module (see index.html) so window.__APP_CONFIG__
// exists at first read. This committed default is empty; docker-entrypoint.sh overwrites it at
// container start with the VITE_* values from the environment. Values here (or injected) take
// precedence over build-time import.meta.env.VITE_* and can change WITHOUT rebuilding the bundle.
// Recognized keys: VITE_API_URL, VITE_AWS_S3_CDN_URL, VITE_COURSE_ID_CO_SO,
// VITE_COURSE_ID_CHUYEN_MON, VITE_SYSTEM_DOMAIN.
window.__APP_CONFIG__ = {};
