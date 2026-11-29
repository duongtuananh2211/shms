import { z } from "zod";
import { route, parseBody, queryOf } from "@/server/api";
import { audit } from "@/server/audit";
import { bookAppointment, listAppointments } from "@/server/services/reception";

// UC06 Đặt lịch khám
export const GET = route({ perm: ["reception", "view"] }, async ({ req }) => {
  const q = z
    .object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      clinicId: z.coerce.number().int().optional(),
      status: z.enum(["BOOKED", "CHECKED_IN", "CANCELLED", "NO_SHOW"]).optional(),
    })
    .parse(queryOf(req));
  return listAppointments(q);
});

const bookSchema = z.object({
  patientId: z.number().int().positive(),
  clinicId: z.number().int().positive(),
  scheduledAt: z.coerce.date(),
  reason: z.string().trim().max(500).optional(),
});

export const POST = route({ perm: ["reception", "manage"] }, async ({ req, user, ip }) => {
  const body = await parseBody(req, bookSchema);
  const appt = await bookAppointment(body);
  await audit({ userId: user.id, username: user.username, action: "CREATE_APPOINTMENT", entity: "appointment", entityId: appt.id, detail: { patientId: body.patientId, clinicId: body.clinicId }, ip });
  return appt;
});
