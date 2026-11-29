import { prisma } from "@/server/db";
import { availableStock } from "@/server/stock";
import { startOfDayVN } from "@/lib/format";

// Danh mục thuốc (chỉ đọc) để bác sĩ tìm thuốc khi kê đơn (UC11).
// Quản lý danh mục, nhập – xuất kho thuộc phân hệ Dược – Kho (Pha 3).

export async function listMedicines(opts: { q?: string; lowStock?: boolean; all?: boolean; limit?: number }) {
  const q = opts.q?.trim();
  const meds = await prisma.medicine.findMany({
    where: {
      ...(opts.all ? {} : { isActive: true }),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { code: { contains: q, mode: "insensitive" } },
              { activeIngredient: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { code: "asc" },
  });
  const ids = meds.map((m) => m.id);
  const avail = await availableStock(ids);
  const expiries = ids.length
    ? await prisma.medicineBatch.groupBy({
        by: ["medicineId"],
        where: { medicineId: { in: ids }, quantity: { gt: 0 }, expiryDate: { gte: startOfDayVN() } },
        _min: { expiryDate: true },
      })
    : [];
  const nearest = new Map(expiries.map((e) => [e.medicineId, e._min.expiryDate]));
  let rows = meds.map((m) => ({
    id: m.id,
    code: m.code,
    name: m.name,
    activeIngredient: m.activeIngredient,
    unit: m.unit,
    price: m.price,
    minStock: m.minStock,
    isActive: m.isActive,
    available: avail.get(m.id) ?? 0,
    nearestExpiry: nearest.get(m.id) ?? null,
  }));
  if (opts.lowStock) rows = rows.filter((r) => r.available < r.minStock);
  if (opts.limit) rows = rows.slice(0, opts.limit);
  return rows;
}
