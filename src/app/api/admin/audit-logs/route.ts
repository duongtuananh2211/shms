import { z } from "zod";
import { prisma } from "@/server/db";
import { route, queryOf } from "@/server/api";
import { startOfDayVN, addDays } from "@/lib/format";

const schema = z.object({
  action: z.string().optional(),
  username: z.string().optional(),
  entity: z.string().optional(),
  entityId: z.string().optional(),
  from: z.string().optional(), // YYYY-MM-DD
  to: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});

export const GET = route({ perm: ["accounts", "manage"] }, async ({ req }) => {
  const q = schema.parse(queryOf(req));
  const where = {
    action: q.action || undefined,
    entity: q.entity || undefined,
    entityId: q.entityId || undefined,
    username: q.username ? { contains: q.username, mode: "insensitive" as const } : undefined,
    createdAt: {
      gte: q.from ? startOfDayVN(q.from) : undefined,
      lt: q.to ? startOfDayVN(addDays(q.to, 1)) : undefined,
    },
  };
  const [total, items, actions] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { id: "desc" },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
      include: { user: { select: { fullName: true, role: { select: { name: true } } } } },
    }),
    prisma.auditLog.findMany({ distinct: ["action"], select: { action: true }, orderBy: { action: "asc" } }),
  ]);
  return { total, page: q.page, pageSize: q.pageSize, items, actions: actions.map((a) => a.action) };
});
