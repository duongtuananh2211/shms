// Định dạng hiển thị theo chuẩn Việt Nam. Dùng được ở cả server và client.

export const TZ = "Asia/Ho_Chi_Minh";

/** Ngày hiện tại (hoặc của `d`) theo giờ Việt Nam, dạng YYYY-MM-DD. */
export function dateKey(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
}

/** Thời điểm 00:00 giờ Việt Nam của ngày `key` (YYYY-MM-DD), dạng Date UTC. */
export function startOfDayVN(key: string = dateKey()): Date {
  return new Date(`${key}T00:00:00+07:00`);
}

/** Cộng `days` ngày vào date key. */
export function addDays(key: string, days: number): string {
  const d = startOfDayVN(key);
  d.setUTCDate(d.getUTCDate() + days);
  return dateKey(d);
}

export function formatMoney(n: number | null | undefined): string {
  return `${new Intl.NumberFormat("vi-VN").format(n ?? 0)} đ`;
}

export function formatNumber(n: number | null | undefined, digits = 0): string {
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: digits }).format(n ?? 0);
}

export function formatDate(d: string | Date | null | undefined): string {
  if (!d) return "—";
  return new Intl.DateTimeFormat("vi-VN", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(d));
}

export function formatDateTime(d: string | Date | null | undefined): string {
  if (!d) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(d));
}

export function formatTime(d: string | Date | null | undefined): string {
  if (!d) return "—";
  return new Intl.DateTimeFormat("vi-VN", { timeZone: TZ, hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(d));
}

export function ageOf(dob: string | Date): number {
  const b = new Date(dob);
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
  return age;
}

export const GENDER_LABELS: Record<string, string> = { MALE: "Nam", FEMALE: "Nữ", OTHER: "Khác" };
