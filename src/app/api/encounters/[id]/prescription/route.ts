import { z } from "zod";
import { route, parseBody, intId } from "@/server/api";
import { cancelPrescription, savePrescription } from "@/server/services/encounters";

const schema = z.object({
  items: z.array(
    z.object({
      medicineId: z.number().int().positive(),
      quantity: z.number().int().positive("Số lượng phải lớn hơn 0"),
      dosage: z.string().trim().min(1, "Bắt buộc nhập liều dùng").max(300),
    }),
  ),
  note: z.string().trim().max(1000).nullish(),
});

// UC11: tạo / thay thế đơn thuốc (TC08 kiểm tra tồn kho)
export const PUT = route<{ id: string }>({ perm: ["encounters", "manage"] }, async ({ req, params, user }) => {
  const body = await parseBody(req, schema);
  return savePrescription(intId(params.id), user.id, body);
});

export const DELETE = route<{ id: string }>({ perm: ["encounters", "manage"] }, async ({ params, user }) => {
  return cancelPrescription(intId(params.id), user.id);
});
