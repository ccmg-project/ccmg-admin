# Monorepo-adapted build for apps/admin (Vite SPA). BUILD CONTEXT MUST BE THE REPO ROOT:
#   docker build -f apps/admin/Dockerfile -t qbroker-admin .
# Node 22 to match the workspace `engines` (>=22.16.0 <23).
FROM node:22-alpine AS build

RUN corepack enable
WORKDIR /repo

# Copy workspace manifests first for better layer caching, then the full tree.
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml* turbo.json ./
COPY . .

RUN pnpm install --frozen-lockfile
# Scoped build — produces apps/admin/dist on its own (Constitution I deployability).
RUN pnpm run build --filter=admin

FROM nginx:1.27-alpine

COPY apps/admin/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/admin/dist /usr/share/nginx/html
COPY apps/admin/docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh

EXPOSE 80

ENTRYPOINT ["/docker-entrypoint.sh"]
