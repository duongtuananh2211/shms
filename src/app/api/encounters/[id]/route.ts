import { z } from "zod";
import { route, parseBody, intId } from "@/server/api";
import { audit } from "@/server/audit";
import { getEncounter, saveDraft } from "@/server/services/encounters";

// Chi tiết phiếu khám — ghi nhật ký xem hồ sơ bệnh nhân (TC20)
export const GET = route<{ id: string }>({ perm: ["encounters", "view"] }, async ({ params, user, ip }) => {
  const enc = await getEncounter(intId(params.id));
  await audit({
    userId: user.id,
    username: user.username,
    action: "VIEW_PATIENT_RECORD",
    entity: "patient",
    entityId: enc.patientId,
    detail: { encounterId: enc.id, encounterCode: enc.code },
    ip,
  });
  return enc;
});

const text = z.string().trim().max(4000).nullish().transform((v) => (v ? v : null));
const draftSchema = z.object({
  symptoms: text,
  examination: text,
  pulse: z.number().int().min(0).max(400).nullish(),
  temperature: z.number().min(25).max(45).nullish(),
  bloodPressure: z.string().trim().max(20).nullish().transform((v) => (v ? v : null)),
  diagnosisCode: z.string().trim().max(20).nullish().transform((v) => (v ? v : null)),
  diagnosisNote: text,
  conclusion: text,
}).partial();

// Lưu nháp: chỉ cập nhật các trường có gửi lên
export const PATCH = route<{ id: string }>({ perm: ["encounters", "manage"] }, async ({ req, params, user }) => {
  const body = await parseBody(req, draftSchema);
  const data = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined));
  return saveDraft(intId(params.id), user.id, data);
});
