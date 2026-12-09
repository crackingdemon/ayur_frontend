# VaidyaOS frontend image. Built on the server by `docker compose`
# (see ayur_backend/deploy/README.md).
FROM node:24-slim

ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY package*.json ./
RUN npm ci

COPY . .
# NEXT_PUBLIC_* values (NEXT_PUBLIC_API_URL) are read from .env and baked in at build time.
RUN npm run build

ENV NODE_ENV=production
EXPOSE 3000
CMD ["node_modules/.bin/next", "start", "-p", "3000"]
