import { z } from "zod";
import { route, queryOf } from "@/server/api";
import { listMedicines } from "@/server/services/medicines";

const flag = z.enum(["1", "0", "true", "false"]).optional().transform((v) => v === "1" || v === "true");

// Danh mục thuốc. Bác sĩ (encounters:view) dùng để tìm thuốc khi kê đơn.
export const GET = route({ perm: [["pharmacy", "view"], ["encounters", "view"]] }, async ({ req }) => {
  const q = z
    .object({ q: z.string().optional(), lowStock: flag, all: flag, limit: z.coerce.number().int().min(1).max(500).optional() })
    .parse(queryOf(req));
  return listMedicines(q);
});
