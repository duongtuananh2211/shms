import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/server/db";
import { route, parseBody, intId, badRequest } from "@/server/api";
import { audit } from "@/server/audit";

const schema = z.object({
  fullName: z.string().trim().min(1).optional(),
  roleId: z.number().int().optional(),
  clinicId: z.number().int().nullable().optional(),
  wardId: z.number().int().nullable().optional(),
  isActive: z.boolean().optional(),
  newPassword: z.string().min(8, "Tối thiểu 8 ký tự").optional(),
  unlock: z.boolean().optional(),
});

// UC03/UC04: sửa thông tin, gán vai trò, khóa/mở khóa, đặt lại mật khẩu
export const PATCH = route<{ id: string }>({ perm: ["accounts", "manage"] }, async ({ req, params, user, ip }) => {
  const id = intId(params.id);
  const body = await parseBody(req, schema);
  if (id === user.id && (body.isActive === false || (body.roleId !== undefined && body.roleId !== (await prisma.user.findUniqueOrThrow({ where: { id } })).roleId))) {
    throw badRequest("Không thể tự khóa hoặc tự đổi vai trò của chính mình");
  }
  const updated = await prisma.user.update({
    where: { id },
    data: {
      fullName: body.fullName,
      roleId: body.roleId,
      clinicId: body.clinicId,
      wardId: body.wardId,
      isActive: body.isActive,
      ...(body.newPassword ? { passwordHash: await bcrypt.hash(body.newPassword, 10) } : {}),
      ...(body.unlock || body.newPassword ? { failedAttempts: 0, lockedUntil: null } : {}),
    },
    select: { id: true, username: true, role: { select: { code: true } } },
  });
  const { newPassword, ...logged } = body;
  await audit({
    userId: user.id, username: user.username, action: body.roleId !== undefined ? "ASSIGN_ROLE" : "UPDATE_USER",
    entity: "user", entityId: id, detail: { ...logged, passwordReset: !!newPassword, role: updated.role.code }, ip,
  });
  return updated;
});
