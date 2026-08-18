# Build context is the repository root: docker build -f apps/frontend/Dockerfile .
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/engine/package.json packages/engine/
COPY apps/backend/package.json apps/backend/
COPY apps/bot/package.json apps/bot/
COPY apps/frontend/package.json apps/frontend/
RUN npm ci

COPY . .

# Baked into the bundle at build time, so it must point at the public API URL.
ARG VITE_API_URL=""
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build --workspace @bja/frontend

FROM nginx:alpine AS runtime
COPY --from=build /app/apps/frontend/dist /usr/share/nginx/html
COPY apps/frontend/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
