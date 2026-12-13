# ABM Agent as one always-on container (Cloudflare Containers or any Docker host).
FROM node:22-bookworm-slim
WORKDIR /srv/app
COPY app/package.json app/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY app/ ./
RUN npx vite build && npm run build:server
ENV NODE_ENV=production PORT=8080 ABM_NO_MYSQL_KEEPER=1 MFILTERIT_CONFIG_DIR=/tmp/mfilterit
EXPOSE 8080
CMD ["node", "server.bundle.mjs"]
