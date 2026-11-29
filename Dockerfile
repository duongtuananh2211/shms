# SHMS – ảnh chạy bản demo MVP (Next.js + Prisma). Dùng chung cho app và bộ giả lập IoT.
FROM node:24-alpine AS build
WORKDIR /app
RUN apk add --no-cache openssl
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npx prisma generate && npm run build

FROM node:24-alpine AS runner
WORKDIR /app
RUN apk add --no-cache openssl tzdata
ENV NODE_ENV=production \
    TZ=Asia/Ho_Chi_Minh \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000
COPY --from=build /app ./
EXPOSE 3000
# Tự tạo CSDL (migrate), nạp dữ liệu mẫu nếu CSDL trống, rồi khởi động
CMD ["sh", "-c", "npx prisma migrate deploy && npx tsx prisma/seed.ts && npx next start -p ${PORT}"]
