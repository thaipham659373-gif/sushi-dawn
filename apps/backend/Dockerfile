# GHI CHÚ ĐỌC MÃ — Dockerfile
# Vai trò: Đóng gói backend thành container qua hai giai đoạn.
# Luồng: Giai đoạn build cài thư viện và biên dịch → giai đoạn chạy lấy dist/dependency production → dùng user node và mở cổng 4000.
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/backend/package.json ./apps/backend/package.json
RUN npm ci --ignore-scripts
COPY apps/backend ./apps/backend
RUN npm run build -w @sushi/backend

FROM node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/backend/package.json ./apps/backend/package.json
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build /app/apps/backend/dist ./apps/backend/dist
RUN mkdir -p /app/storage && chown node:node /app/storage
USER node
ENV HOST=0.0.0.0 PORT=4000 STORAGE_DIR=/app/storage
EXPOSE 4000
CMD ["node","apps/backend/dist/server.js"]
