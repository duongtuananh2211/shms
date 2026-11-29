import { z } from "zod";
import { route, parseBody, intId } from "@/server/api";
import { setTicketStatus } from "@/server/services/queue";

export const PATCH = route<{ id: string }>({ perm: [["reception", "manage"], ["encounters", "manage"]] }, async ({ req, params }) => {
  const id = intId(params.id);
  const body = await parseBody(req, z.object({ status: z.enum(["SKIPPED", "WAITING"]) }));
  return setTicketStatus(id, body.status);
});
