// Ma trận phân quyền theo vai trò — Bảng 35 của báo cáo.
// Dùng chung cho cả giao diện (ẩn menu) và API (kiểm tra quyền).
// Q = toàn quyền ("manage", bao gồm cả "view"), X = chỉ xem ("view").

export const FUNCTIONS = [
  "accounts", // Tài khoản, phân quyền
  "reception", // Bệnh nhân, lịch, lấy số
  "encounters", // Khám, chẩn đoán, kê đơn
  "inpatient", // Hồ sơ, nhập viện, giường
  "services", // Chỉ định, kết quả
  "pharmacy", // Dược, kho
  "billing", // Tính phí, thanh toán
  "vitals", // Sinh hiệu
  "reports", // KPI, báo cáo
] as const;
export type Fn = (typeof FUNCTIONS)[number];

export type Level = "view" | "manage";
export type PermCode = `${Fn}:${Level}`;

export const FUNCTION_LABELS: Record<Fn, string> = {
  accounts: "Tài khoản, phân quyền",
  reception: "Bệnh nhân, lịch, lấy số",
  encounters: "Khám, chẩn đoán, kê đơn",
  inpatient: "Hồ sơ, nhập viện, giường",
  services: "Chỉ định, kết quả",
  pharmacy: "Dược, kho",
  billing: "Tính phí, thanh toán",
  vitals: "Sinh hiệu",
  reports: "KPI, báo cáo",
};

export const ROLES = [
  "ADMIN",
  "RECEPTION",
  "DOCTOR",
  "NURSE",
  "LAB",
  "PHARMACIST",
  "CASHIER",
  "DIRECTOR",
] as const;
export type RoleCode = (typeof ROLES)[number];

export const ROLE_LABELS: Record<RoleCode, string> = {
  ADMIN: "Quản trị",
  RECEPTION: "Tiếp đón",
  DOCTOR: "Bác sĩ",
  NURSE: "Điều dưỡng",
  LAB: "Kỹ thuật viên CLS",
  PHARMACIST: "Dược sĩ",
  CASHIER: "Thu ngân",
  DIRECTOR: "Ban giám đốc",
};

type Cell = "Q" | "X" | "-";
//                      QT   TĐ   BS   ĐD   CLS  DS   TN   BGĐ
const MATRIX: Record<Fn, [Cell, Cell, Cell, Cell, Cell, Cell, Cell, Cell]> = {
  accounts:   ["Q", "-", "-", "-", "-", "-", "-", "-"],
  reception:  ["X", "Q", "X", "X", "-", "-", "X", "-"],
  encounters: ["X", "-", "Q", "X", "-", "X", "-", "-"],
  inpatient:  ["X", "-", "Q", "Q", "-", "-", "-", "X"],
  services:   ["X", "-", "Q", "X", "Q", "-", "-", "-"],
  pharmacy:   ["X", "-", "X", "-", "-", "Q", "-", "X"],
  billing:    ["X", "-", "-", "-", "-", "-", "Q", "X"],
  vitals:     ["X", "-", "X", "Q", "-", "-", "-", "X"],
  reports:    ["Q", "-", "-", "-", "-", "-", "-", "Q"],
};

/** Quyền mặc định của từng vai trò theo Bảng 35 (dùng khi seed). */
export function defaultPermissions(role: RoleCode): PermCode[] {
  const idx = ROLES.indexOf(role);
  const out: PermCode[] = [];
  for (const fn of FUNCTIONS) {
    const cell = MATRIX[fn][idx];
    if (cell === "Q") out.push(`${fn}:manage`, `${fn}:view`);
    else if (cell === "X") out.push(`${fn}:view`);
  }
  return out;
}

export function allPermissionCodes(): { code: PermCode; name: string }[] {
  return FUNCTIONS.flatMap((fn) => [
    { code: `${fn}:view` as PermCode, name: `${FUNCTION_LABELS[fn]} — xem` },
    { code: `${fn}:manage` as PermCode, name: `${FUNCTION_LABELS[fn]} — toàn quyền` },
  ]);
}

/** "manage" bao gồm "view". */
export function hasPerm(perms: readonly string[], fn: Fn, level: Level = "view"): boolean {
  if (perms.includes(`${fn}:manage`)) return true;
  return level === "view" && perms.includes(`${fn}:view`);
}

export type PermReq = [Fn, Level];

/** true nếu có ít nhất một trong các quyền yêu cầu. */
export function hasAnyPerm(perms: readonly string[], reqs: PermReq | PermReq[]): boolean {
  const list: PermReq[] = Array.isArray(reqs[0]) ? (reqs as PermReq[]) : [reqs as PermReq];
  return list.some(([fn, level]) => hasPerm(perms, fn, level));
}
