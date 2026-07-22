#!/bin/sh
set -eu

escape_js() {
  printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g'
}

# Write runtime config from the container environment (VITE_* keys). This runs before nginx starts,
# so the served env-config.js reflects the current environment without rebuilding the bundle.
cat > /usr/share/nginx/html/env-config.js <<EOF
window.__APP_CONFIG__ = {
  VITE_API_URL: "$(escape_js "${VITE_API_URL:-}")",
  VITE_COURSE_ID_CO_SO: "$(escape_js "${VITE_COURSE_ID_CO_SO:-}")",
  VITE_COURSE_ID_CHUYEN_MON: "$(escape_js "${VITE_COURSE_ID_CHUYEN_MON:-}")",
  VITE_AWS_S3_CDN_URL: "$(escape_js "${VITE_AWS_S3_CDN_URL:-}")",
  VITE_SYSTEM_DOMAIN: "$(escape_js "${VITE_SYSTEM_DOMAIN:-}")"
};
EOF

exec nginx -g "daemon off;"
