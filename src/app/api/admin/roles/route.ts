import { prisma } from "@/server/db";
import { route } from "@/server/api";

export const GET = route({ perm: ["accounts", "manage"] }, async () => {
  const roles = await prisma.role.findMany({
    orderBy: { id: "asc" },
    include: { permissions: { include: { permission: true } }, _count: { select: { users: true } } },
  });
  return roles.map((r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    userCount: r._count.users,
    permissions: r.permissions.map((p) => p.permission.code),
  }));
});
