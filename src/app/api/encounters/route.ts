import { z } from "zod";
import { route, parseBody, queryOf } from "@/server/api";
import { listEncounters, startEncounter } from "@/server/services/encounters";

// UC09: danh sách phiếu khám
export const GET = route({ perm: ["encounters", "view"] }, async ({ req, user }) => {
  const q = z
    .object({
      scope: z.enum(["mine", "all"]).optional(),
      status: z.enum(["IN_PROGRESS", "COMPLETED", "CANCELLED"]).optional(),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    })
    .parse(queryOf(req));
  return listEncounters(user.id, q);
});

// Gọi số vào khám
export const POST = route({ perm: ["encounters", "manage"] }, async ({ req, user }) => {
  const { ticketId } = await parseBody(req, z.object({ ticketId: z.number().int().positive() }));
  return startEncounter(user.id, ticketId);
});
