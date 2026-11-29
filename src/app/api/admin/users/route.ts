import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/server/db";
import { route, parseBody, queryOf } from "@/server/api";
import { audit } from "@/server/audit";

const userSelect = {
  id: true, username: true, fullName: true, isActive: true, failedAttempts: true, lockedUntil: true, lastLoginAt: true, createdAt: true,
  role: { select: { id: true, code: true, name: true } },
  clinic: { select: { id: true, name: true } },
  ward: { select: { id: true, name: true } },
} as const;

// UC03 Quản lý tài khoản
export const GET = route({ perm: ["accounts", "manage"] }, async ({ req }) => {
  const q = z.object({ q: z.string().optional(), roleId: z.coerce.number().optional() }).parse(queryOf(req));
  return prisma.user.findMany({
    where: {
      roleId: q.roleId,
      ...(q.q ? { OR: [{ username: { contains: q.q, mode: "insensitive" } }, { fullName: { contains: q.q, mode: "insensitive" } }] } : {}),
    },
    select: userSelect,
    orderBy: { id: "asc" },
  });
});

const createSchema = z.object({
  username: z.string().trim().min(3, "Tối thiểu 3 ký tự").regex(/^[a-z0-9._-]+$/, "Chỉ dùng chữ thường không dấu, số, . _ -"),
  fullName: z.string().trim().min(1, "Bắt buộc"),
  password: z.string().min(8, "Tối thiểu 8 ký tự"),
  roleId: z.number().int(),
  clinicId: z.number().int().nullable().optional(),
  wardId: z.number().int().nullable().optional(),
});

export const POST = route({ perm: ["accounts", "manage"] }, async ({ req, user, ip }) => {
  const body = await parseBody(req, createSchema);
  const created = await prisma.user.create({
    data: {
      username: body.username,
      fullName: body.fullName,
      passwordHash: await bcrypt.hash(body.password, 10),
      roleId: body.roleId,
      clinicId: body.clinicId ?? null,
      wardId: body.wardId ?? null,
    },
    select: userSelect,
  });
  await audit({ userId: user.id, username: user.username, action: "CREATE_USER", entity: "user", entityId: created.id, detail: { username: created.username, role: created.role.code }, ip });
  return created;
});
