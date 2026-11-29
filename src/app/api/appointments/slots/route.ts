import { z } from "zod";
import { route, queryOf } from "@/server/api";
import { listSlots } from "@/server/services/reception";
import { dateKey } from "@/lib/format";

export const GET = route({ perm: ["reception", "view"] }, async ({ req }) => {
  const q = z
    .object({ clinicId: z.coerce.number().int().positive(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default(dateKey()) })
    .parse(queryOf(req));
  return listSlots(q.clinicId, q.date);
});
