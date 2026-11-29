import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma, nextCode, type Tx } from "@/server/db";
import { badRequest, conflict, notFound } from "@/server/api";
import { addDays, dateKey, startOfDayVN } from "@/lib/format";
import { issueTicket } from "./queue";

// ───────── Bệnh nhân (UC05) ─────────

const emptyToUndef = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const optStr = z.preprocess(emptyToUndef, z.string().trim().optional());
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải có dạng YYYY-MM-DD");

const patientFields = {
  fullName: z.string().trim().min(1, "Bắt buộc nhập họ tên"),
  dateOfBirth: dateStr.refine((d) => d <= dateKey(), "Ngày sinh không được ở tương lai"),
  gender: z.enum(["MALE", "FEMALE", "OTHER"]),
  nationalId: z.preprocess(emptyToUndef, z.string().regex(/^\d{12}$/, "Số CCCD gồm đúng 12 chữ số").optional()),
  phone: z.preprocess(emptyToUndef, z.string().trim().regex(/^[0-9+\s.-]{8,15}$/, "Số điện thoại không hợp lệ").optional()),
  address: optStr,
  insuranceNumber: optStr,
  insuranceRate: z.preprocess((v) => (v === "" || v === null ? undefined : v), z.union([z.literal(80), z.literal(95), z.literal(100)]).optional()),
  insuranceExpiry: z.preprocess(emptyToUndef, dateStr.optional()),
};

function checkInsurance(v: { insuranceNumber?: string; insuranceRate?: number }, ctx: z.RefinementCtx) {
  if (v.insuranceNumber && !v.insuranceRate) ctx.addIssue({ code: "custom", path: ["insuranceRate"], message: "Bắt buộc chọn mức hưởng khi có số thẻ BHYT" });
}

export const createPatientSchema = z.object(patientFields).superRefine(checkInsurance);
export const updatePatientSchema = z.object(patientFields).superRefine(checkInsurance);
export type PatientInput = z.infer<typeof createPatientSchema>;

const toDate = (s?: string) => (s ? new Date(`${s}T00:00:00.000Z`) : null);

function patientData(b: PatientInput) {
  return {
    fullName: b.fullName,
    dateOfBirth: toDate(b.dateOfBirth)!,
    gender: b.gender,
    nationalId: b.nationalId ?? null,
    phone: b.phone ?? null,
    address: b.address ?? null,
    insuranceNumber: b.insuranceNumber ?? null,
    insuranceRate: b.insuranceNumber ? (b.insuranceRate ?? null) : null,
    insuranceExpiry: b.insuranceNumber ? toDate(b.insuranceExpiry) : null,
  };
}

/** TC04: trùng CCCD → 409 kèm hồ sơ cũ để gợi ý. */
async function assertUniqueNationalId(db: Tx, nationalId: string | undefined, exceptId?: number) {
  if (!nationalId) return;
  const existing = await db.patient.findUnique({
    where: { nationalId },
    select: { id: true, code: true, fullName: true, dateOfBirth: true, phone: true },
  });
  if (existing && existing.id !== exceptId) throw conflict("Số CCCD đã tồn tại trong hệ thống", { existing });
}

async function duplicateFromRace(e: unknown, nationalId?: string): Promise<never> {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && nationalId) {
    const existing = await prisma.patient.findUnique({
      where: { nationalId },
      select: { id: true, code: true, fullName: true, dateOfBirth: true, phone: true },
    });
    throw conflict("Số CCCD đã tồn tại trong hệ thống", { existing });
  }
  throw e;
}

export async function listPatients(q: { q?: string; page: number; pageSize: number }) {
  const term = q.q?.trim();
  const where: Prisma.PatientWhereInput = term
    ? {
        OR: [
          { code: { contains: term, mode: "insensitive" } },
          { fullName: { contains: term, mode: "insensitive" } },
          { nationalId: { contains: term } },
          { phone: { contains: term } },
          { insuranceNumber: { contains: term, mode: "insensitive" } },
        ],
      }
    : {};
  const [items, total] = await Promise.all([
    prisma.patient.findMany({ where, orderBy: { id: "desc" }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
    prisma.patient.count({ where }),
  ]);
  return { items, total };
}

export async function createPatient(body: PatientInput) {
  try {
    return await prisma.$transaction(async (tx) => {
      await assertUniqueNationalId(tx, body.nationalId);
      const code = await nextCode(tx, "BN");
      return tx.patient.create({ data: { code, ...patientData(body) } });
    });
  } catch (e) {
    return duplicateFromRace(e, body.nationalId);
  }
}

export async function updatePatient(id: number, body: PatientInput) {
  try {
    return await prisma.$transaction(async (tx) => {
      if (!(await tx.patient.findUnique({ where: { id }, select: { id: true } }))) throw notFound("Không tìm thấy bệnh nhân");
      await assertUniqueNationalId(tx, body.nationalId, id);
      return tx.patient.update({ where: { id }, data: patientData(body) });
    });
  } catch (e) {
    return duplicateFromRace(e, body.nationalId);
  }
}

export async function getPatient(id: number) {
  const p = await prisma.patient.findUnique({
    where: { id },
    include: {
      _count: { select: { encounters: true, admissions: true, appointments: true, invoices: true } },
      encounters: {
        orderBy: { startedAt: "desc" },
        take: 5,
        select: { id: true, code: true, startedAt: true, status: true, diagnosisCode: true, clinic: { select: { name: true } } },
      },
      appointments: {
        orderBy: { scheduledAt: "desc" },
        take: 5,
        select: { id: true, scheduledAt: true, status: true, clinic: { select: { name: true } } },
      },
    },
  });
  if (!p) throw notFound("Không tìm thấy bệnh nhân");
  return p;
}

// ───────── Lịch hẹn (UC06) ─────────

const SLOT_MIN = 30;
const FIRST_HOUR = 7;
const SLOT_COUNT = 20; // 07:00 … 16:30
const VN_OFFSET_MS = 7 * 3600_000;

export const slotTimes = Array.from({ length: SLOT_COUNT }, (_, i) => {
  const m = FIRST_HOUR * 60 + i * SLOT_MIN;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
});

const slotDate = (date: string, time: string) => new Date(`${date}T${time}:00+07:00`);

/** "HH:mm" theo giờ Việt Nam của một thời điểm. */
function vnTime(d: Date) {
  const v = new Date(d.getTime() + VN_OFFSET_MS);
  return `${String(v.getUTCHours()).padStart(2, "0")}:${String(v.getUTCMinutes()).padStart(2, "0")}`;
}

async function slotCounts(db: Tx | typeof prisma, clinicId: number, date: string) {
  const start = startOfDayVN(date);
  const end = startOfDayVN(addDays(date, 1));
  const rows = await db.appointment.groupBy({
    by: ["scheduledAt"],
    where: { clinicId, scheduledAt: { gte: start, lt: end }, status: { not: "CANCELLED" } },
    _count: { _all: true },
  });
  return new Map(rows.map((r) => [vnTime(r.scheduledAt), r._count._all]));
}

export async function listSlots(clinicId: number, date: string) {
  const clinic = await prisma.clinic.findUnique({ where: { id: clinicId }, select: { slotCapacity: true } });
  if (!clinic) throw notFound("Không tìm thấy phòng khám");
  const counts = await slotCounts(prisma, clinicId, date);
  return slotTimes.map((time) => {
    const booked = counts.get(time) ?? 0;
    return { time, scheduledAt: slotDate(date, time).toISOString(), booked, capacity: clinic.slotCapacity, full: booked >= clinic.slotCapacity };
  });
}

export async function listAppointments(q: { date?: string; clinicId?: number; status?: string }) {
  const date = q.date ?? dateKey();
  return prisma.appointment.findMany({
    where: {
      scheduledAt: { gte: startOfDayVN(date), lt: startOfDayVN(addDays(date, 1)) },
      ...(q.clinicId ? { clinicId: q.clinicId } : {}),
      ...(q.status ? { status: q.status as never } : {}),
    },
    include: {
      patient: { select: { id: true, code: true, fullName: true, phone: true } },
      clinic: { select: { id: true, name: true, room: true } },
      ticket: { select: { id: true, number: true, status: true } },
    },
    orderBy: [{ scheduledAt: "asc" }, { id: "asc" }],
  });
}

export async function bookAppointment(input: { patientId: number; clinicId: number; scheduledAt: Date; reason?: string }) {
  const { patientId, clinicId, scheduledAt, reason } = input;
  const date = dateKey(scheduledAt);
  const time = vnTime(scheduledAt);
  if (!slotTimes.includes(time) || scheduledAt.getTime() % (SLOT_MIN * 60_000) !== 0) {
    throw badRequest("Khung giờ không hợp lệ (07:00 – 16:30, mỗi khung 30 phút)");
  }
  if (scheduledAt.getTime() < Date.now()) throw badRequest("Không thể đặt lịch vào khung giờ đã qua");

  return prisma.$transaction(async (tx) => {
    const [patient, clinic] = await Promise.all([
      tx.patient.findUnique({ where: { id: patientId }, select: { id: true } }),
      tx.clinic.findUnique({ where: { id: clinicId }, select: { id: true, slotCapacity: true } }),
    ]);
    if (!patient) throw notFound("Không tìm thấy bệnh nhân");
    if (!clinic) throw notFound("Không tìm thấy phòng khám");

    // Khóa theo (phòng khám, ngày) để hai yêu cầu cùng lúc không vượt sức chứa khung giờ
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${clinicId}::int, hashtext(${date}))`;

    const counts = await slotCounts(tx, clinicId, date);
    if ((counts.get(time) ?? 0) >= clinic.slotCapacity) {
      const now = Date.now();
      const suggestions = slotTimes
        .filter((t) => t > time && slotDate(date, t).getTime() >= now && (counts.get(t) ?? 0) < clinic.slotCapacity)
        .slice(0, 3)
        .map((t) => ({ time: t, scheduledAt: slotDate(date, t).toISOString(), booked: counts.get(t) ?? 0, capacity: clinic.slotCapacity }));
      throw conflict("Khung giờ đã đầy", { suggestions });
    }

    const dup = await tx.appointment.findFirst({ where: { patientId, clinicId, scheduledAt, status: { not: "CANCELLED" } }, select: { id: true } });
    if (dup) throw conflict("Bệnh nhân đã có lịch hẹn ở khung giờ này");

    return tx.appointment.create({
      data: { patientId, clinicId, scheduledAt, reason: reason || null },
      include: { patient: { select: { id: true, code: true, fullName: true } }, clinic: { select: { id: true, name: true } } },
    });
  });
}

export async function cancelAppointment(id: number) {
  const res = await prisma.appointment.updateMany({ where: { id, status: "BOOKED" }, data: { status: "CANCELLED" } });
  if (res.count === 0) {
    const a = await prisma.appointment.findUnique({ where: { id }, select: { id: true } });
    if (!a) throw notFound("Không tìm thấy lịch hẹn");
    throw conflict("Chỉ hủy được lịch hẹn chưa check-in");
  }
  return prisma.appointment.findUnique({ where: { id } });
}

/** Check-in lịch hẹn trong ngày và cấp số thứ tự. */
export async function checkInAppointment(id: number) {
  return prisma.$transaction(async (tx) => {
    const appt = await tx.appointment.findUnique({ where: { id } });
    if (!appt) throw notFound("Không tìm thấy lịch hẹn");
    if (appt.status !== "BOOKED") throw conflict("Lịch hẹn này không ở trạng thái chờ check-in");
    if (dateKey(appt.scheduledAt) !== dateKey()) throw badRequest("Chỉ check-in được lịch hẹn của ngày hôm nay");
    const claimed = await tx.appointment.updateMany({ where: { id, status: "BOOKED" }, data: { status: "CHECKED_IN" } });
    if (claimed.count === 0) throw conflict("Lịch hẹn đã được check-in");
    const ticket = await issueTicket(tx, { patientId: appt.patientId, clinicId: appt.clinicId, appointmentId: id });
    return { appointment: { ...appt, status: "CHECKED_IN" as const }, ticket };
  });
}
