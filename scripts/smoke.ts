/* eslint-disable @typescript-eslint/no-explicit-any -- script kiểm thử đọc JSON tự do */
/**
 * Kiểm thử chấp nhận qua API cho Pha 1: kịch bản demo (Bảng 37) và các test case TC01–TC08 (Bảng 38).
 * Cần server đang chạy và CSDL đã seed.
 *
 *   npm run smoke                       # mặc định http://localhost:3000
 *   BASE_URL=http://host:3000 npm run smoke
 */
import { PrismaClient } from "@prisma/client";
import { readFileSync, existsSync } from "node:fs";

// Nạp .env nếu chạy ngoài Docker
if (existsSync(".env")) {
  for (const line of readFileSync(".env", "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const PASSWORD = process.env.DEMO_PASSWORD ?? "Demo@123";
const prisma = new PrismaClient();

// ───────── Tiện ích ─────────

type Res = { status: number; body: any };
const results: { id: string; name: string; ok: boolean; note: string }[] = [];

function check(id: string, name: string, ok: boolean, note = "") {
  results.push({ id, name, ok, note });
  console.log(`${ok ? "✅" : "❌"} ${id.padEnd(6)} ${name}${note ? ` — ${note}` : ""}`);
}

class Client {
  cookie = "";
  constructor(public username: string) {}
  async req(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Res> {
    const r = await fetch(BASE + path, {
      method,
      headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(this.cookie ? { Cookie: this.cookie } : {}), ...headers },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      redirect: "manual",
    });
    const set = r.headers.get("set-cookie");
    if (set) this.cookie = set.split(";")[0];
    const text = await r.text();
    let parsed: any = text;
    try {
      parsed = JSON.parse(text);
    } catch {
      /* HTML */
    }
    return { status: r.status, body: parsed };
  }
  get = (p: string) => this.req("GET", p);
  post = (p: string, b: unknown = {}) => this.req("POST", p, b);
  put = (p: string, b: unknown) => this.req("PUT", p, b);
  patch = (p: string, b: unknown) => this.req("PATCH", p, b);
  async login(password = PASSWORD) {
    return this.post("/api/auth/login", { username: this.username, password });
  }
}

async function as(username: string) {
  const c = new Client(username);
  const r = await c.login();
  if (r.status !== 200) throw new Error(`Không đăng nhập được ${username}: ${r.status} ${JSON.stringify(r.body)}`);
  return c;
}

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
const rand = (n: number) => String(Math.floor(Math.random() * 10 ** n)).padStart(n, "0");
const tag = rand(4);

async function lastAudit(where: object) {
  return prisma.auditLog.findFirst({ where, orderBy: { id: "desc" } });
}

// ───────── Kịch bản ─────────

async function main() {
  console.log(`SHMS smoke test → ${BASE} (ngày ${today})\n`);

  // TC01 – đăng nhập đúng, vào đúng vai trò
  const roles: Record<string, string> = {
    admin: "ADMIN", tiepdon: "RECEPTION", bacsi: "DOCTOR", dieuduong: "NURSE",
    ktv: "LAB", duocsi: "PHARMACIST", thungan: "CASHIER", giamdoc: "DIRECTOR",
  };
  const u: Record<string, Client> = {};
  let allOk = true;
  for (const [name, role] of Object.entries(roles)) {
    u[name] = await as(name);
    const me = await u[name].get("/api/auth/me");
    if (me.body?.role !== role) allOk = false;
  }
  check("TC01", "Đăng nhập đúng → đúng vai trò", allOk, "8 tài khoản Bảng 40");

  // TC02 – sai mật khẩu 5 lần → khóa 5 phút
  {
    const c = new Client("bacsi3");
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await c.login("sai-mat-khau")).status);
    const after = await c.login(); // mật khẩu đúng nhưng đang bị khóa
    const ok = codes.slice(0, 4).every((s) => s === 401) && codes[4] === 423 && after.status === 423;
    check("TC02", "Sai mật khẩu 5 lần → tạm khóa 5 phút", ok, `mã: ${codes.join(",")} → đúng mật khẩu: ${after.status}`);
    const bacsi3 = await prisma.user.findUniqueOrThrow({ where: { username: "bacsi3" } });
    await u.admin.patch(`/api/admin/users/${bacsi3.id}`, { unlock: true });
  }

  // Bước 1 – Tiếp đón: đăng ký bệnh nhân có BHYT 80%, đặt lịch, cấp số
  const clinics = (await u.admin.get("/api/lookups")).body.clinics as { id: number; code: string; examFee: number }[];
  const pkNoi = clinics.find((c) => c.code === "PK-NOI")!;
  const cccd = `0791${rand(8)}`;
  const p1 = await u.tiepdon.post("/api/patients", {
    fullName: `Nguyễn Văn Demo ${tag}`, dateOfBirth: "1985-03-12", gender: "MALE", nationalId: cccd, phone: "0912345678",
    address: "TP. Thái Bình", insuranceNumber: `GD4${rand(10)}`, insuranceRate: 80,
  });
  check("DEMO1a", "Tiếp đón đăng ký bệnh nhân mới có BHYT", p1.status === 200, p1.body?.code);
  const patient1 = p1.body;

  // TC04 – trùng CCCD
  const dup = await u.tiepdon.post("/api/patients", { fullName: "Trùng CCCD", dateOfBirth: "1990-01-01", gender: "FEMALE", nationalId: cccd });
  check("TC04", "Đăng ký trùng CCCD → báo tồn tại, gợi ý hồ sơ cũ", dup.status === 409 && dup.body?.details?.existing?.id === patient1.id, dup.body?.error);

  // Đặt lịch (ngày mai) — TC05 khung giờ đầy
  {
    const tomorrow = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(Date.now() + 86400000));
    const clinic = clinics.find((c) => c.code === "PK-TMH")!;
    const slots = (await u.tiepdon.get(`/api/appointments/slots?clinicId=${clinic.id}&date=${tomorrow}`)).body as any[];
    const slot = slots.find((s) => !s.full && s.booked === 0) ?? slots.find((s) => !s.full);
    const others = await prisma.patient.findMany({ take: 12, orderBy: { id: "asc" } });
    let booked = 0;
    let last: Res = { status: 0, body: null };
    for (const p of others) {
      last = await u.tiepdon.post("/api/appointments", { patientId: p.id, clinicId: clinic.id, scheduledAt: slot.scheduledAt, reason: "Smoke test" });
      if (last.status === 200) booked++;
      if (last.status === 409) break;
    }
    check("DEMO1b", "Tiếp đón đặt lịch khám", booked >= 1, `${booked} lịch vào ${slot.time} ${tomorrow}`);
    check("TC05", "Đặt lịch vào khung giờ đã đầy → từ chối, gợi ý giờ khác", last.status === 409 && (last.body?.details?.suggestions?.length ?? 0) > 0,
      `${last.body?.error}; gợi ý: ${(last.body?.details?.suggestions ?? []).map((s: any) => s.time).join(", ")}`);
  }

  // Cấp số cho bệnh nhân demo
  const t1 = await u.tiepdon.post("/api/queue", { patientId: patient1.id, clinicId: pkNoi.id });
  check("DEMO1c", "Tiếp đón cấp số thứ tự tại phòng khám Nội", t1.status === 200, `số ${t1.body?.number}`);

  // TC06 – hai người lấy số cùng lúc
  {
    const mk = (n: string) =>
      u.tiepdon.post("/api/patients", { fullName: `Lấy số ${n} ${tag}`, dateOfBirth: "1970-01-01", gender: "OTHER" }).then((r) => r.body);
    const [a, b] = await Promise.all([mk("A"), mk("B")]);
    const [ra, rb] = await Promise.all([
      u.tiepdon.post("/api/queue", { patientId: a.id, clinicId: pkNoi.id }),
      u.tiepdon.post("/api/queue", { patientId: b.id, clinicId: pkNoi.id }),
    ]);
    const ok = ra.status === 200 && rb.status === 200 && ra.body.number !== rb.body.number && Math.abs(ra.body.number - rb.body.number) === 1;
    check("TC06", "Hai người lấy số cùng lúc → hai số khác nhau, tăng dần", ok, `${ra.body?.number} và ${rb.body?.number}`);
  }

  // Bước 2 – Bác sĩ gọi số, lập phiếu khám
  const enc = await u.bacsi.post("/api/encounters", { ticketId: t1.body.id });
  check("DEMO2a", "Bác sĩ gọi số vào khám, lập phiếu khám", enc.status === 200, enc.body?.code);
  const encId = enc.body.id as number;
  // TC07 – kết thúc khám thiếu chẩn đoán
  const noDx = await u.bacsi.post(`/api/encounters/${encId}/complete`);
  check("TC07", "Lưu phiếu khám thiếu chẩn đoán → bắt buộc nhập", noDx.status === 400, noDx.body?.error);

  // Bước 4 – chẩn đoán ICD-10, kê đơn 2 loại thuốc
  await u.bacsi.patch(`/api/encounters/${encId}`, { symptoms: "Sốt, đau họng 3 ngày", diagnosisCode: "J02.9", conclusion: "Điều trị ngoại trú" });
  const meds = (await u.bacsi.get("/api/medicines?q=paracetamol 500")).body as any[];
  const meds2 = (await u.bacsi.get("/api/medicines?q=amoxicillin")).body as any[];
  const m1 = meds.find((m) => m.available > 20)!;
  const m2 = meds2.find((m) => m.available > 20)!;
  const tooMuch = await u.bacsi.put(`/api/encounters/${encId}/prescription`, { items: [{ medicineId: m1.id, quantity: 999999, dosage: "x" }] });
  check("TC08", "Kê số lượng lớn hơn tồn kho → cảnh báo không đủ thuốc", tooMuch.status === 409 && tooMuch.body?.details?.shortages?.length === 1, tooMuch.body?.error);
  const pres = await u.bacsi.put(`/api/encounters/${encId}/prescription`, {
    items: [
      { medicineId: m1.id, quantity: 10, dosage: "Ngày 2 lần, mỗi lần 1 viên khi sốt" },
      { medicineId: m2.id, quantity: 14, dosage: "Ngày 2 lần, mỗi lần 1 viên sau ăn" },
    ],
  });
  const done = await u.bacsi.post(`/api/encounters/${encId}/complete`);
  check("DEMO4", "Chẩn đoán ICD-10, kê đơn 2 thuốc, kết thúc khám", pres.status === 200 && done.status === 200, `${pres.body?.code ?? ""} ${done.body?.status ?? done.body?.error}`);

  // TC03 – thu ngân gọi API kê đơn → 403 + ghi nhật ký
  const denied = await u.thungan.put(`/api/encounters/${encId}/prescription`, { items: [] });
  const deniedLog = await lastAudit({ action: "ACCESS_DENIED", username: "thungan", entityId: { contains: `/api/encounters/${encId}/prescription` } });
  check("TC03", "Thu ngân gọi API kê đơn → 403, ghi nhật ký", denied.status === 403 && !!deniedLog);

  // Bước 11 – Tiếp đón thử mở chức năng kê đơn → bị từ chối
  {
    const api = await u.tiepdon.put(`/api/encounters/${encId}/prescription`, { items: [] });
    const page = await u.tiepdon.get(`/encounters/${encId}`);
    const pageDenied = typeof page.body === "string" && page.body.includes("Từ chối truy cập");
    check("DEMO11", "Tiếp đón mở chức năng kê đơn → bị từ chối (API 403 + trang chặn)", api.status === 403 && pageDenied);
  }

  // Tổng kết
  const failed = results.filter((r) => !r.ok);
  const tcs = results.filter((r) => r.id.startsWith("TC"));
  console.log(`\nTổng: ${results.length} kiểm tra, đạt ${results.length - failed.length}, không đạt ${failed.length}`);
  console.log(`Test case Bảng 38: ${tcs.filter((r) => r.ok).length}/${tcs.length} đạt`);
  if (failed.length) {
    console.log("Không đạt:", failed.map((f) => f.id).join(", "));
    process.exitCode = 1;
  }
}

main()
  .catch((e) => {
    console.error("Lỗi khi chạy smoke test:", e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
