import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/server/db";
import { route, parseBody, badRequest } from "@/server/api";
import { audit } from "@/server/audit";

const schema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8, "Mật khẩu mới tối thiểu 8 ký tự"),
  })
  .refine((v) => v.currentPassword !== v.newPassword, { message: "Mật khẩu mới phải khác mật khẩu cũ", path: ["newPassword"] });

// UC02 Đổi mật khẩu
export const POST = route({}, async ({ req, user, ip }) => {
  const body = await parseBody(req, schema);
  const u = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!(await bcrypt.compare(body.currentPassword, u.passwordHash))) throw badRequest("Mật khẩu hiện tại không đúng");
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(body.newPassword, 10) } });
  await audit({ userId: user.id, username: user.username, action: "CHANGE_PASSWORD", entity: "user", entityId: user.id, ip });
  return { ok: true };
});
