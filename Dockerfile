FROM node:22-alpine AS builder

WORKDIR /app

# Install native dependencies required for Puppeteer / Chromium
RUN apk add --no-cache chromium nss freetype harfbuzz ca-certificates ttf-freefont

ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true

# Copy root and workspace manifests
COPY package*.json ./
COPY apps/api/package*.json ./apps/api/
COPY apps/admin/package*.json ./apps/admin/
COPY apps/web/package*.json ./apps/web/
COPY packages ./packages/

# Use npm install to gracefully handle workspace lockfile resolution
RUN npm install

# Copy full repository source
COPY . .

# Build shared internal workspace packages first
RUN npm run build --workspace=@secondeye/types --if-present
RUN npm run build --workspace=@secondeye/config --if-present
RUN npm run build --workspace=@secondeye/validation --if-present
RUN npm run build --workspace=@secondeye/utils --if-present
RUN npm run build --workspace=@secondeye/ui --if-present

# Build the API service
RUN npm run build --workspace=@secondeye/api

EXPOSE 5000

ENV NODE_ENV=production

CMD ["npm", "run", "start", "--workspace=@secondeye/api"]
