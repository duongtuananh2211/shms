import type { Prisma } from "@prisma/client";
import { prisma, nextCode } from "@/server/db";
import { badRequest, conflict, forbidden, notFound } from "@/server/api";
import { availableStock } from "@/server/stock";
import { addDays, startOfDayVN } from "@/lib/format";

// UC09 Lập phiếu khám, UC10 Chẩn đoán ICD-10, UC11 Kê đơn thuốc

export const MSG_DIAGNOSIS_REQUIRED = "Bắt buộc nhập chẩn đoán (mã ICD-10) trước khi kết thúc khám";

const patientBrief = { select: { id: true, code: true, fullName: true, dateOfBirth: true, gender: true, insuranceNumber: true, insuranceRate: true } } as const;

/** Gọi số vào khám: ticket → IN_PROGRESS và tạo phiếu khám (mọi thao tác trong một transaction). */
export async function startEncounter(doctorId: number, ticketId: number) {
  return prisma.$transaction(async (tx) => {
    const ticket = await tx.queueTicket.findUnique({ where: { id: ticketId } });
    if (!ticket) throw notFound("Không tìm thấy số thứ tự");
    if (ticket.status !== "WAITING" && ticket.status !== "CALLED") {
      throw conflict("Số thứ tự này không còn ở trạng thái chờ khám");
    }
    // Chống hai bác sĩ gọi cùng một số: chỉ một yêu cầu đổi được trạng thái
    const claimed = await tx.queueTicket.updateMany({
      where: { id: ticketId, status: { in: ["WAITING", "CALLED"] } },
      data: { status: "IN_PROGRESS" },
    });
    if (claimed.count === 0) throw conflict("Số thứ tự này đã được gọi vào khám");
    if (!ticket.calledAt) await tx.queueTicket.update({ where: { id: ticketId }, data: { calledAt: new Date() } });

    return tx.encounter.create({
      data: {
        code: await nextCode(tx, "LK"),
        doctorId,
        clinicId: ticket.clinicId,
        patientId: ticket.patientId,
        ticketId: ticket.id,
      },
      include: { patient: patientBrief },
    });
  });
}

export async function listEncounters(
  userId: number,
  q: { scope?: "mine" | "all"; status?: "IN_PROGRESS" | "COMPLETED" | "CANCELLED"; date?: string },
) {
  const where: Prisma.EncounterWhereInput = {};
  if (q.scope === "mine") where.doctorId = userId;
  if (q.status) where.status = q.status;
  if (q.date) where.startedAt = { gte: startOfDayVN(q.date), lt: startOfDayVN(addDays(q.date, 1)) };
  return prisma.encounter.findMany({
    where,
    orderBy: { startedAt: "desc" },
    take: 200,
    include: {
      patient: patientBrief,
      diagnosis: true,
      clinic: { select: { id: true, name: true } },
      doctor: { select: { id: true, fullName: true } },
      ticket: { select: { id: true, number: true } },
    },
  });
}

const detailInclude = {
  patient: true,
  clinic: true,
  doctor: { select: { id: true, fullName: true } },
  ticket: true,
  diagnosis: true,
  prescription: { include: { items: { orderBy: { id: "asc" }, include: { medicine: true } } } },
} satisfies Prisma.EncounterInclude;

export async function getEncounter(id: number) {
  const enc = await prisma.encounter.findUnique({ where: { id }, include: detailInclude });
  if (!enc) throw notFound("Không tìm thấy phiếu khám");
  return enc;
}

async function loadOwn(id: number, doctorId: number) {
  const enc = await prisma.encounter.findUnique({ where: { id } });
  if (!enc) throw notFound("Không tìm thấy phiếu khám");
  if (enc.doctorId !== doctorId) throw forbidden("Chỉ bác sĩ phụ trách mới được sửa phiếu khám này");
  return enc;
}

export type EncounterDraft = {
  symptoms?: string | null;
  examination?: string | null;
  pulse?: number | null;
  temperature?: number | null;
  bloodPressure?: string | null;
  diagnosisCode?: string | null;
  diagnosisNote?: string | null;
  conclusion?: string | null;
};

/** Lưu nháp phiếu khám (chỉ khi đang khám). */
export async function saveDraft(id: number, doctorId: number, draft: EncounterDraft) {
  const enc = await loadOwn(id, doctorId);
  if (enc.status !== "IN_PROGRESS") throw conflict("Phiếu khám đã kết thúc, không thể chỉnh sửa");
  if (draft.diagnosisCode) {
    const icd = await prisma.icd10.findUnique({ where: { code: draft.diagnosisCode } });
    if (!icd) throw badRequest(`Mã ICD-10 "${draft.diagnosisCode}" không tồn tại trong danh mục`);
  }
  return prisma.encounter.update({
    where: { id },
    data: draft,
    include: { patient: patientBrief, diagnosis: true },
  });
}

/** Kết thúc khám: bắt buộc có chẩn đoán (TC07). */
export async function completeEncounter(id: number, doctorId: number) {
  const enc = await loadOwn(id, doctorId);
  if (enc.status !== "IN_PROGRESS") throw conflict("Phiếu khám đã kết thúc");
  if (!enc.diagnosisCode) throw badRequest(MSG_DIAGNOSIS_REQUIRED);
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const done = await tx.encounter.updateMany({
      where: { id, status: "IN_PROGRESS" },
      data: { status: "COMPLETED", completedAt: now },
    });
    if (done.count === 0) throw conflict("Phiếu khám đã kết thúc");
    if (enc.ticketId) await tx.queueTicket.update({ where: { id: enc.ticketId }, data: { status: "DONE", finishedAt: now } });
    return tx.encounter.findUniqueOrThrow({ where: { id }, include: { patient: patientBrief, diagnosis: true } });
  });
}

export function searchIcd10(q: string) {
  const term = q.trim();
  return prisma.icd10.findMany({
    where: term ? { OR: [{ code: { contains: term, mode: "insensitive" } }, { name: { contains: term, mode: "insensitive" } }] } : undefined,
    orderBy: { code: "asc" },
    take: 20,
  });
}

// ───────── Đơn thuốc ─────────

export type PrescriptionInput = { items: { medicineId: number; quantity: number; dosage: string }[]; note?: string | null };

const prescriptionInclude = { items: { orderBy: { id: "asc" }, include: { medicine: true } } } satisfies Prisma.PrescriptionInclude;

/** Tạo hoặc thay thế đơn thuốc (chỉ khi chưa có đơn hoặc đơn còn PENDING). Mảng rỗng = xóa đơn PENDING. */
export async function savePrescription(encounterId: number, doctorId: number, input: PrescriptionInput) {
  const enc = await loadOwn(encounterId, doctorId);
  if (enc.status === "CANCELLED") throw conflict("Phiếu khám đã bị hủy");

  const ids = input.items.map((i) => i.medicineId);
  if (new Set(ids).size !== ids.length) throw badRequest("Mỗi thuốc chỉ được xuất hiện một lần trong đơn");

  return prisma.$transaction(async (tx) => {
    const existing = await tx.prescription.findUnique({ where: { encounterId } });
    if (existing && existing.status !== "PENDING") {
      throw conflict(existing.status === "DISPENSED" ? "Đơn thuốc đã được cấp phát, không thể sửa" : "Đơn thuốc đã bị hủy, không thể sửa");
    }

    if (input.items.length === 0) {
      if (existing) {
        await tx.prescriptionItem.deleteMany({ where: { prescriptionId: existing.id } });
        await tx.prescription.delete({ where: { id: existing.id } });
      }
      return { deleted: true, prescription: null };
    }

    const medicines = await tx.medicine.findMany({ where: { id: { in: ids }, isActive: true } });
    const byId = new Map(medicines.map((m) => [m.id, m]));
    const missing = ids.filter((id) => !byId.has(id));
    if (missing.length) throw badRequest("Có thuốc không tồn tại hoặc đã ngừng sử dụng", { medicineIds: missing });

    // TC08: số lượng kê vượt tồn kho khả dụng
    const stock = await availableStock(ids, tx);
    const shortages = input.items
      .filter((i) => i.quantity > (stock.get(i.medicineId) ?? 0))
      .map((i) => ({ medicineId: i.medicineId, name: byId.get(i.medicineId)!.name, requested: i.quantity, available: stock.get(i.medicineId) ?? 0 }));
    if (shortages.length) throw conflict("Không đủ thuốc trong kho", { shortages });

    const items = input.items.map((i) => ({
      medicineId: i.medicineId,
      quantity: i.quantity,
      dosage: i.dosage,
      unitPrice: byId.get(i.medicineId)!.price,
    }));
    const note = input.note?.trim() || null;

    let prescriptionId: number;
    if (existing) {
      prescriptionId = existing.id;
      await tx.prescriptionItem.deleteMany({ where: { prescriptionId } });
      await tx.prescription.update({ where: { id: prescriptionId }, data: { note, doctorId } });
      await tx.prescriptionItem.createMany({ data: items.map((i) => ({ ...i, prescriptionId })) });
    } else {
      const created = await tx.prescription.create({
        data: { code: await nextCode(tx, "DT"), encounterId, doctorId, note, items: { create: items } },
      });
      prescriptionId = created.id;
    }
    const prescription = await tx.prescription.findUniqueOrThrow({ where: { id: prescriptionId }, include: prescriptionInclude });
    return { deleted: false, prescription };
  });
}

/** Hủy đơn thuốc còn PENDING. */
export async function cancelPrescription(encounterId: number, doctorId: number) {
  await loadOwn(encounterId, doctorId);
  const rx = await prisma.prescription.findUnique({ where: { encounterId } });
  if (!rx) throw notFound("Phiếu khám chưa có đơn thuốc");
  const res = await prisma.prescription.updateMany({ where: { id: rx.id, status: "PENDING" }, data: { status: "CANCELLED" } });
  if (res.count === 0) throw conflict(rx.status === "DISPENSED" ? "Đơn thuốc đã được cấp phát, không thể hủy" : "Đơn thuốc đã bị hủy trước đó");
  return prisma.prescription.findUniqueOrThrow({ where: { id: rx.id }, include: prescriptionInclude });
}
