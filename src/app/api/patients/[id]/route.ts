import { route, parseBody, intId } from "@/server/api";
import { audit } from "@/server/audit";
import { getPatient, updatePatient, updatePatientSchema } from "@/server/services/reception";

const VIEW_PERMS: ["reception" | "encounters" | "inpatient" | "billing", "view"][] = [
  ["reception", "view"],
  ["encounters", "view"],
  ["inpatient", "view"],
  ["billing", "view"],
];

export const GET = route<{ id: string }>({ perm: VIEW_PERMS }, async ({ params, user, ip }) => {
  const id = intId(params.id);
  const patient = await getPatient(id);
  await audit({ userId: user.id, username: user.username, action: "VIEW_PATIENT_RECORD", entity: "patient", entityId: id, detail: { code: patient.code, via: "reception" }, ip });
  return patient;
});

export const PATCH = route<{ id: string }>({ perm: ["reception", "manage"] }, async ({ req, params, user, ip }) => {
  const id = intId(params.id);
  const body = await parseBody(req, updatePatientSchema);
  const patient = await updatePatient(id, body);
  await audit({ userId: user.id, username: user.username, action: "UPDATE_PATIENT", entity: "patient", entityId: id, detail: { code: patient.code }, ip });
  return patient;
});
