import Link from "next/link";
import { getCurrentUser } from "@/server/auth";
import { NAV } from "@/lib/nav";
import { hasAnyPerm } from "@/lib/rbac";

const DESCRIPTIONS: Record<string, string> = {
  "/reception": "Đăng ký bệnh nhân, đặt lịch khám, cấp và gọi số thứ tự",
  "/encounters": "Hàng chờ phòng khám, phiếu khám, chẩn đoán ICD-10, kê đơn",
  "/admin/users": "Quản lý tài khoản người dùng, gán vai trò",
  "/admin/roles": "Ma trận phân quyền theo vai trò",
  "/admin/audit": "Nhật ký đăng nhập, truy cập hồ sơ, từ chối quyền",
};

export default async function HomePage() {
  const user = (await getCurrentUser())!;
  const items = NAV.filter((n) => n.href !== "/" && n.perm && hasAnyPerm(user.permissions, n.perm));
  const hour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()));
  const greet = hour < 11 ? "Chào buổi sáng" : hour < 14 ? "Chào buổi trưa" : hour < 18 ? "Chào buổi chiều" : "Chào buổi tối";

  return (
    <div>
      <div className="mb-6 rounded-2xl bg-gradient-to-r from-brand-600 to-teal-600 p-6 text-white shadow-sm">
        <div className="text-brand-100">{greet},</div>
        <h1 className="mt-1 text-2xl font-semibold">{user.fullName}</h1>
        <div className="mt-1 text-brand-100">Vai trò: {user.roleName}</div>
      </div>
      <h2 className="mb-3 text-lg font-semibold text-slate-800">Chức năng của bạn</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((n) => (
          <Link key={n.href} href={n.href} className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-brand-300 hover:shadow">
            <div className="text-lg font-semibold text-slate-900 group-hover:text-brand-700">{n.label}</div>
            <p className="mt-1 text-slate-500">{DESCRIPTIONS[n.href]}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
