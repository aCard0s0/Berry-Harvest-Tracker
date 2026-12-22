# The pnpm lockfile only contains linux-x64 native binaries, so build on amd64.
FROM --platform=linux/amd64 node:24-slim AS deps
RUN npm install -g pnpm@10
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile

# Same per-package builds as the Replit deployment (these skip the typecheck).
FROM deps AS build-api
RUN NODE_ENV=production pnpm --filter @workspace/api-server run build

FROM deps AS build-web
# Must be non-empty: createClient("") throws and blanks the page.
ARG SUPABASE_URL
ARG SUPABASE_ANON_KEY
RUN NODE_ENV=production pnpm --filter @workspace/mirtilo-app run build

FROM node:24-slim AS api
WORKDIR /app
COPY --from=build-api /app/artifacts/api-server/dist ./dist
ENV NODE_ENV=production PORT=8080
USER node
CMD ["node", "--enable-source-maps", "dist/index.mjs"]

FROM nginx:alpine AS web
COPY deploy/local/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build-web /app/artifacts/mirtilo-app/dist /usr/share/nginx/html
