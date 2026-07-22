# Standalone build for ccmg-admin-page-fe (Vite SPA).
# GitHub Actions uses this directory as the Docker build context.
FROM node:22-alpine AS build

WORKDIR /app

# Copy npm manifests first to keep dependency installation cacheable.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
COPY docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh

EXPOSE 80

ENTRYPOINT ["/docker-entrypoint.sh"]
