# Build context is the repository root: docker build -f apps/backend/Dockerfile .
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/engine/package.json packages/engine/
COPY apps/backend/package.json apps/backend/
COPY apps/bot/package.json apps/bot/
COPY apps/frontend/package.json apps/frontend/
RUN npm ci

COPY . .

# Prisma validates the datasource block while generating, so it needs a syntactically
# valid URL here. The real one arrives at runtime from the environment.
ENV DATABASE_URL="postgresql://placeholder:placeholder@localhost:5432/placeholder"
RUN npx prisma generate --schema apps/backend/prisma/schema.postgres.prisma
RUN npm run build --workspace @bja/backend

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/apps/backend/dist ./apps/backend/dist
COPY --from=build /app/apps/backend/package.json ./apps/backend/package.json
COPY --from=build /app/apps/backend/prisma ./apps/backend/prisma

USER node
WORKDIR /app/apps/backend
EXPOSE 3001
CMD ["node", "dist/index.js"]
