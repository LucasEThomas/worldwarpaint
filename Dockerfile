FROM node:22-slim

WORKDIR /app

COPY package.json package-lock.json ./
COPY app_server/package.json app_server/package.json
COPY game_server/package.json game_server/package.json

RUN npm ci

COPY app_server app_server
COPY game_server game_server
COPY shared shared
COPY scripts scripts
COPY client client
COPY vite.config.mjs vite.config.mjs

RUN npm run build && npm prune --omit=dev

ENV NODE_ENV=production
ENV PORT=8080

EXPOSE 8080

USER node

CMD ["node", "scripts/server.js"]
