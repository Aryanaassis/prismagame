# syntax=docker/dockerfile:1
# Servidor autoritativo — imagem de produção (multi-stage, sem devDependencies, usuário não-root).

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
COPY --chown=node:node migrations ./migrations
COPY --chown=node:node content ./content
USER node
EXPOSE 8080
# o primeiro boot grava o mundo de 1 m no banco (~1 min no PostgreSQL nativo; spec 008): 5 min de carência
ENV NODE_OPTIONS=--max-old-space-size=4096
HEALTHCHECK --interval=10s --timeout=3s --start-period=300s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "dist/main/index.js"]
