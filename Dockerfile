FROM node:20-alpine AS builder

WORKDIR /app

# Install system dependencies needed for native tools & Chromium for Puppeteer on Alpine
RUN apk add --no-cache chromium nss freetype harfbuzz ca-certificates ttf-freefont

ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true

# Copy package files for monorepo caching
COPY package*.json ./
COPY apps/api/package*.json ./apps/api/
COPY apps/admin/package*.json ./apps/admin/
COPY apps/web/package*.json ./apps/web/
COPY packages ./packages/

# Install dependencies across workspaces
RUN npm ci

# Copy full monorepo source
COPY . .

# 1. Build shared packages first
RUN npm run build --workspace=@secondeye/types --if-present
RUN npm run build --workspace=@secondeye/config --if-present
RUN npm run build --workspace=@secondeye/validation --if-present
RUN npm run build --workspace=@secondeye/utils --if-present
RUN npm run build --workspace=@secondeye/ui --if-present

# 2. Build the API workspace
RUN npm run build --workspace=@secondeye/api

# Prune dev dependencies for production
RUN npm prune --production

EXPOSE 5000

ENV NODE_ENV=production

CMD ["npm", "run", "start", "--workspace=@secondeye/api"]
