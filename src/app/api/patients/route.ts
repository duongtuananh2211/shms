import { z } from "zod";
import { route, parseBody, queryOf } from "@/server/api";
import { audit } from "@/server/audit";
import { createPatient, createPatientSchema, listPatients } from "@/server/services/reception";

// UC05 Đăng ký bệnh nhân
export const GET = route(
  { perm: [["reception", "view"], ["encounters", "view"], ["inpatient", "view"], ["billing", "view"]] },
  async ({ req }) => {
    const q = z
      .object({
        q: z.string().optional(),
        page: z.coerce.number().int().min(1).default(1),
        pageSize: z.coerce.number().int().min(1).max(100).default(20),
      })
      .parse(queryOf(req));
    return listPatients(q);
  },
);

export const POST = route({ perm: ["reception", "manage"] }, async ({ req, user, ip }) => {
  const body = await parseBody(req, createPatientSchema);
  const patient = await createPatient(body);
  await audit({ userId: user.id, username: user.username, action: "CREATE_PATIENT", entity: "patient", entityId: patient.id, detail: { code: patient.code }, ip });
  return patient;
});
