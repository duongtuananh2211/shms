import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cho phép chạy nhiều tiến trình dev song song với thư mục build riêng (NEXT_DIST_DIR=.next-a)
  distDir: process.env.NEXT_DIST_DIR || ".next",
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
