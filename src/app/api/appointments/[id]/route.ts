import { z } from "zod";
import { route, parseBody, intId } from "@/server/api";
import { audit } from "@/server/audit";
import { cancelAppointment } from "@/server/services/reception";

export const PATCH = route<{ id: string }>({ perm: ["reception", "manage"] }, async ({ req, params, user, ip }) => {
  const id = intId(params.id);
  await parseBody(req, z.object({ status: z.literal("CANCELLED") }));
  const appt = await cancelAppointment(id);
  await audit({ userId: user.id, username: user.username, action: "CANCEL_APPOINTMENT", entity: "appointment", entityId: id, ip });
  return appt;
});
