import type { PermReq } from "./rbac";

export type NavItem = { href: string; label: string; icon: string; perm: PermReq | PermReq[] | null };

// Mỗi vai trò chỉ thấy các menu được phép (mục 3.4 báo cáo).
export const NAV: NavItem[] = [
  { href: "/", label: "Trang chủ", icon: "home", perm: null },
  { href: "/reception", label: "Tiếp đón", icon: "reception", perm: ["reception", "view"] },
  { href: "/encounters", label: "Khám bệnh", icon: "stethoscope", perm: ["encounters", "view"] },
  { href: "/admin/users", label: "Tài khoản", icon: "users", perm: ["accounts", "manage"] },
  { href: "/admin/roles", label: "Phân quyền", icon: "shield", perm: ["accounts", "manage"] },
  { href: "/admin/audit", label: "Nhật ký", icon: "log", perm: ["accounts", "manage"] },
];
