#!/bin/sh
set -eu

escape_js() {
  printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g'
}

cat > /usr/share/nginx/html/env-config.js <<EOF
window.__APP_CONFIG__ = {
  REACT_APP_API_URL: "$(escape_js "${REACT_APP_API_URL:-}")",
  REACT_APP_COURSE_ID_CO_SO: "$(escape_js "${REACT_APP_COURSE_ID_CO_SO:-}")",
  REACT_APP_COURSE_ID_CHUYEN_MON: "$(escape_js "${REACT_APP_COURSE_ID_CHUYEN_MON:-}")",
  REACT_APP_AWS_S3_CDN_URL: "$(escape_js "${REACT_APP_AWS_S3_CDN_URL:-}")",
  REACT_APP_SYSTEM_DOMAIN: "$(escape_js "${REACT_APP_SYSTEM_DOMAIN:-}")"
};
EOF

exec nginx -g "daemon off;"
