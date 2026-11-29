import { z } from "zod";
import { route, parseBody, queryOf } from "@/server/api";
import { audit } from "@/server/audit";
import { issueWalkIn, listTickets } from "@/server/services/queue";

export const GET = route({ perm: [["reception", "view"], ["encounters", "view"]] }, async ({ req }) => {
  const q = z
    .object({
      clinicId: z.coerce.number().int().optional(),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      status: z.enum(["WAITING", "CALLED", "IN_PROGRESS", "DONE", "SKIPPED"]).optional(),
    })
    .parse(queryOf(req));
  return listTickets(q);
});

// UC07 Cấp số thứ tự cho bệnh nhân vãng lai
export const POST = route({ perm: ["reception", "manage"] }, async ({ req, user, ip }) => {
  const body = await parseBody(req, z.object({ patientId: z.number().int().positive(), clinicId: z.number().int().positive() }));
  const ticket = await issueWalkIn(body.patientId, body.clinicId);
  await audit({ userId: user.id, username: user.username, action: "ISSUE_TICKET", entity: "queue_ticket", entityId: ticket.id, detail: { number: ticket.number, clinicId: body.clinicId }, ip });
  return ticket;
});
