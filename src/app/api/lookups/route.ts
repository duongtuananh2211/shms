import { prisma } from "@/server/db";
import { route } from "@/server/api";

// Danh mục dùng chung cho các form (mọi người dùng đã đăng nhập).
export const GET = route({}, async () => {
  const [clinics, wards, roles] = await Promise.all([
    prisma.clinic.findMany({ orderBy: { id: "asc" } }),
    prisma.ward.findMany({ orderBy: { id: "asc" }, include: { _count: { select: { beds: true } } } }),
    prisma.role.findMany({ orderBy: { id: "asc" }, select: { id: true, code: true, name: true } }),
  ]);
  return {
    clinics,
    wards: wards.map(({ _count, ...w }) => ({ ...w, bedCount: _count.beds })),
    roles,
  };
});
