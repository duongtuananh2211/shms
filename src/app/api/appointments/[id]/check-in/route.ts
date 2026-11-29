import { route, intId } from "@/server/api";
import { audit } from "@/server/audit";
import { checkInAppointment } from "@/server/services/reception";

// Check-in lịch hẹn và cấp số thứ tự (UC06 + UC07)
export const POST = route<{ id: string }>({ perm: ["reception", "manage"] }, async ({ params, user, ip }) => {
  const id = intId(params.id);
  const result = await checkInAppointment(id);
  await audit({ userId: user.id, username: user.username, action: "CHECK_IN", entity: "appointment", entityId: id, detail: { ticket: result.ticket.number }, ip });
  return result;
});
