import { route, intId } from "@/server/api";
import { completeEncounter } from "@/server/services/encounters";

// Kết thúc khám (TC07: bắt buộc có chẩn đoán)
export const POST = route<{ id: string }>({ perm: ["encounters", "manage"] }, async ({ params, user }) => {
  return completeEncounter(intId(params.id), user.id);
});
