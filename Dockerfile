# syntax=docker/dockerfile:1
#
# Ảnh chạy thật của hệ thống quản lý nhà trọ: một tiến trình Node, một cổng.
# Express phục vụ luôn giao diện đã build, nên không cần web server riêng.
#
# Dựng:   docker build -t nha-tro .
# Chạy:   docker run -p 5000:5000 -v nha-tro-data:/var/data \
#           -e JWT_SECRET=<chuoi-ngau-nhien-dai> -e AUTO_SEED=true -e DEMO_MODE=true nha-tro
# Dữ liệu (SQLite và ảnh biên lai) nằm trong /var/data: nhớ gắn ổ đĩa hoặc volume vào đó,
# nếu không thì mất hết khi bỏ container.

ARG NODE_VERSION=22

# Tầng 1: build giao diện. Công cụ build (Vite, plugin React) ở lại tầng này, không vào ảnh cuối.
FROM node:${NODE_VERSION}-bookworm-slim AS client-build
WORKDIR /app/client
COPY client/package.json client/package-lock.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# Tầng 2: thư viện của máy chủ, chỉ bản chạy thật (không có công cụ test) và Prisma Client đã sinh.
# Prisma cần openssl để nạp bộ máy truy vấn trên Debian bản gọn.
FROM node:${NODE_VERSION}-bookworm-slim AS server-deps
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
COPY server/prisma ./prisma
RUN npm ci --omit=dev && npx prisma generate

# Tầng 3: ảnh chạy thật, chỉ chép những gì cần.
FROM node:${NODE_VERSION}-bookworm-slim AS runtime
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /var/data

# Máy chủ tự áp migration lúc khởi động khi NODE_ENV=production (xem server/src/startup.js).
# JWT_SECRET không có mặc định: thiếu thì máy chủ báo lỗi và không chạy.
ENV NODE_ENV=production \
    PORT=5000 \
    DATABASE_URL=file:/var/data/house.db \
    UPLOADS_DIR=/var/data/uploads

WORKDIR /app
COPY --from=server-deps /app/server/node_modules ./server/node_modules
COPY server/package.json ./server/package.json
COPY server/prisma ./server/prisma
COPY server/src ./server/src
COPY server/tools/create-landlord.js ./server/tools/create-landlord.js
# Máy chủ tìm giao diện ở ../client/dist so với thư mục server
COPY --from=client-build /app/client/dist ./client/dist

WORKDIR /app/server
EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 5000) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"

CMD ["node", "src/server.js"]
