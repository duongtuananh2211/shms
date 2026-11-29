import { z } from "zod";
import { prisma } from "@/server/db";
import { route, parseBody, intId, badRequest } from "@/server/api";
import { audit } from "@/server/audit";
import { allPermissionCodes } from "@/lib/rbac";

const valid = new Set<string>(allPermissionCodes().map((p) => p.code));
const schema = z.object({ permissions: z.array(z.string()) });

// UC04 Gán quyền cho vai trò. "manage" luôn kéo theo "view".
export const PUT = route<{ id: string }>({ perm: ["accounts", "manage"] }, async ({ req, params, user, ip }) => {
  const id = intId(params.id);
  const body = await parseBody(req, schema);
  const codes = new Set(body.permissions.filter((c) => valid.has(c)));
  for (const c of [...codes]) if (c.endsWith(":manage")) codes.add(c.replace(":manage", ":view"));

  const role = await prisma.role.findUniqueOrThrow({ where: { id } });
  if (role.code === "ADMIN" && !codes.has("accounts:manage")) {
    throw badRequest("Không thể gỡ quyền quản trị tài khoản khỏi vai trò Quản trị");
  }
  const perms = await prisma.permission.findMany({ where: { code: { in: [...codes] } } });
  await prisma.$transaction([
    prisma.rolePermission.deleteMany({ where: { roleId: id } }),
    prisma.rolePermission.createMany({ data: perms.map((p) => ({ roleId: id, permissionId: p.id })) }),
  ]);
  await audit({ userId: user.id, username: user.username, action: "UPDATE_ROLE_PERMISSIONS", entity: "role", entityId: role.code, detail: { permissions: [...codes] }, ip });
  return { id, permissions: [...codes] };
});
