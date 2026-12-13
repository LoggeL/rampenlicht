# Multi-Stage: Vite-Client baut nach server/public, Server-TS nach dist.
# node:24 wegen stabilem node:sqlite (Accounts/Stats).

FROM node:24.24.0-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
COPY client/package.json client/package-lock.json ./client/
COPY server/package.json server/package-lock.json ./server/
COPY shared/ ./shared/

RUN npm ci --prefix client && npm ci --prefix server

COPY client/ ./client/
COPY server/ ./server/

RUN npm run build --prefix client
RUN npm run build --prefix server
RUN npm prune --omit=dev --prefix server

FROM node:24.24.0-alpine

WORKDIR /app/server

ENV PUBLIC_DIR=/app/server/public
ENV DB_PATH=/data/rampenlicht.db

VOLUME /data

COPY --from=builder /app/server/dist ./dist
COPY --from=builder /app/server/node_modules ./node_modules
COPY --from=builder /app/server/public ./public
COPY --from=builder /app/server/package.json ./

EXPOSE 3001

CMD ["node", "dist/server/src/index.js"]
