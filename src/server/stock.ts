import { prisma, type Db } from "./db";
import { startOfDayVN } from "@/lib/format";

/**
 * Tồn kho khả dụng (chỉ tính các lô còn hạn dùng) theo từng thuốc.
 * Dùng chung cho kê đơn (TC08 cảnh báo không đủ thuốc) và kho dược.
 */
export async function availableStock(medicineIds: number[], db: Db = prisma): Promise<Map<number, number>> {
  const out = new Map<number, number>(medicineIds.map((id) => [id, 0]));
  if (!medicineIds.length) return out;
  const rows = await db.medicineBatch.groupBy({
    by: ["medicineId"],
    where: { medicineId: { in: medicineIds }, quantity: { gt: 0 }, expiryDate: { gte: startOfDayVN() } },
    _sum: { quantity: true },
  });
  for (const r of rows) out.set(r.medicineId, r._sum.quantity ?? 0);
  return out;
}
