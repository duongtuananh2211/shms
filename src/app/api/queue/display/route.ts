import { z } from "zod";
import { route, queryOf } from "@/server/api";
import { queueDisplay } from "@/server/services/queue";

// UC08 Màn hình gọi số: mọi người dùng đã đăng nhập
export const GET = route({}, async ({ req }) => {
  const q = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).parse(queryOf(req));
  return queueDisplay(q.date);
});
