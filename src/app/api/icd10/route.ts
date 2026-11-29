import { z } from "zod";
import { route, queryOf } from "@/server/api";
import { searchIcd10 } from "@/server/services/encounters";

// UC10: tìm mã ICD-10 theo mã hoặc tên
export const GET = route({ perm: ["encounters", "view"] }, async ({ req }) => {
  const { q } = z.object({ q: z.string().optional() }).parse(queryOf(req));
  return searchIcd10(q ?? "");
});
