import { prisma, type Tx } from "@/server/db";
import { badRequest, conflict, notFound } from "@/server/api";
import { dateKey } from "@/lib/format";

const ACTIVE = ["WAITING", "CALLED", "IN_PROGRESS"] as const;

/**
 * Cấp số thứ tự (UC07). Số được lấy nguyên tử bằng INSERT ... ON CONFLICT DO UPDATE
 * nên hai yêu cầu đồng thời luôn nhận hai số khác nhau, tăng dần (TC06).
 * Phải gọi bên trong prisma.$transaction.
 */
export async function issueTicket(tx: Tx, input: { patientId: number; clinicId: number; appointmentId?: number | null }) {
  const date = dateKey();
  const [patient, clinic] = await Promise.all([
    tx.patient.findUnique({ where: { id: input.patientId }, select: { id: true } }),
    tx.clinic.findUnique({ where: { id: input.clinicId }, select: { id: true } }),
  ]);
  if (!patient) throw notFound("Không tìm thấy bệnh nhân");
  if (!clinic) throw notFound("Không tìm thấy phòng khám");

  const existing = await tx.queueTicket.findFirst({
    where: { patientId: input.patientId, clinicId: input.clinicId, date, status: { in: [...ACTIVE] } },
    select: { id: true, number: true, status: true },
  });
  if (existing) throw conflict(`Bệnh nhân đã có số thứ tự ${existing.number} đang chờ ở phòng khám này`, { existing });

  const rows = await tx.$queryRaw<{ last: number }[]>`
    INSERT INTO queue_counters ("clinicId", date, last) VALUES (${input.clinicId}, ${date}, 1)
    ON CONFLICT ("clinicId", date) DO UPDATE SET last = queue_counters.last + 1
    RETURNING last`;
  const number = rows[0].last;

  return tx.queueTicket.create({
    data: { clinicId: input.clinicId, patientId: input.patientId, appointmentId: input.appointmentId ?? null, date, number },
    include: { clinic: { select: { id: true, name: true, room: true } }, patient: { select: { id: true, code: true, fullName: true } } },
  });
}

/** Lấy số cho bệnh nhân vãng lai (không hẹn trước). */
export function issueWalkIn(patientId: number, clinicId: number) {
  return prisma.$transaction((tx) => issueTicket(tx, { patientId, clinicId }));
}

export async function listTickets(q: { clinicId?: number; date?: string; status?: string }) {
  return prisma.queueTicket.findMany({
    where: {
      date: q.date ?? dateKey(),
      ...(q.clinicId ? { clinicId: q.clinicId } : {}),
      ...(q.status ? { status: q.status as never } : {}),
    },
    include: {
      patient: { select: { id: true, code: true, fullName: true, dateOfBirth: true, gender: true, insuranceRate: true } },
      clinic: { select: { id: true, name: true, room: true } },
    },
    orderBy: [{ clinicId: "asc" }, { number: "asc" }],
  });
}

/** Bỏ qua / khôi phục số. Chỉ cho phép các chuyển trạng thái hợp lệ. */
export async function setTicketStatus(id: number, status: "SKIPPED" | "WAITING") {
  const from = status === "SKIPPED" ? (["WAITING", "CALLED"] as const) : (["SKIPPED"] as const);
  const res = await prisma.queueTicket.updateMany({ where: { id, status: { in: [...from] } }, data: { status } });
  if (res.count === 0) {
    const t = await prisma.queueTicket.findUnique({ where: { id }, select: { status: true } });
    if (!t) throw notFound("Không tìm thấy số thứ tự");
    throw badRequest(status === "SKIPPED" ? "Chỉ bỏ qua được số đang chờ hoặc đã gọi" : "Chỉ khôi phục được số đã bỏ qua");
  }
  return prisma.queueTicket.findUnique({ where: { id }, include: { patient: { select: { id: true, code: true, fullName: true } } } });
}

/** Dữ liệu màn hình TV: mỗi phòng khám một thẻ (UC08). */
export async function queueDisplay(date: string = dateKey()) {
  const [clinics, tickets] = await Promise.all([
    prisma.clinic.findMany({ orderBy: { id: "asc" }, select: { id: true, name: true, room: true } }),
    prisma.queueTicket.findMany({
      where: { date, status: { in: ["WAITING", "CALLED", "IN_PROGRESS"] } },
      select: { clinicId: true, number: true, status: true, calledAt: true },
      orderBy: { number: "asc" },
    }),
  ]);
  return {
    date,
    clinics: clinics.map((c) => {
      const mine = tickets.filter((t) => t.clinicId === c.id);
      const waiting = mine.filter((t) => t.status === "WAITING");
      const current = mine
        .filter((t) => (t.status === "CALLED" || t.status === "IN_PROGRESS") && t.calledAt)
        .sort((a, b) => b.calledAt!.getTime() - a.calledAt!.getTime())[0];
      return {
        clinicId: c.id,
        name: c.name,
        room: c.room,
        current: current?.number ?? null,
        next: waiting.slice(0, 5).map((t) => t.number),
        waiting: waiting.length,
      };
    }),
  };
}
