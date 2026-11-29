"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  Activity, BarChart3, BedDouble, ClipboardList, FlaskConical, Home, KeyRound, LogOut, Menu, Pill,
  Receipt, ScrollText, ShieldCheck, Stethoscope, Users, HeartPulse,
} from "lucide-react";
import { NAV } from "@/lib/nav";
import { hasAnyPerm } from "@/lib/rbac";
import { useSession } from "./session";
import { cn } from "./ui";
import { api } from "@/lib/client";

const ICONS: Record<string, typeof Home> = {
  home: Home, reception: ClipboardList, stethoscope: Stethoscope, flask: FlaskConical, bed: BedDouble,
  activity: Activity, pill: Pill, receipt: Receipt, chart: BarChart3, users: Users, shield: ShieldCheck, log: ScrollText,
};

export function AppShell({ children }: { children: ReactNode }) {
  const user = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const items = NAV.filter((n) => n.perm === null || hasAnyPerm(user.permissions, n.perm));

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
    router.refresh();
  }

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/"));

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-16 items-center gap-2 border-b border-slate-100 px-5">
          <div className="flex size-9 items-center justify-center rounded-lg bg-brand-600 text-white">
            <HeartPulse className="size-5" />
          </div>
          <div>
            <div className="font-semibold leading-tight text-slate-900">SHMS</div>
            <div className="text-xs text-slate-500">Bệnh viện thông minh</div>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto p-3">
          {items.map((n) => {
            const Icon = ICONS[n.icon] ?? Home;
            return (
              <Link
                key={n.href}
                href={n.href}
                onClick={() => setOpen(false)}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-[15px] font-medium transition-colors",
                  isActive(n.href) ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                )}
              >
                <Icon className="size-5" />
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-slate-100 p-3">
          <div className="px-3 pb-2">
            <div className="truncate font-medium text-slate-900">{user.fullName}</div>
            <div className="text-sm text-slate-500">{user.roleName} · {user.username}</div>
          </div>
          <Link href="/account/password" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100">
            <KeyRound className="size-4" /> Đổi mật khẩu
          </Link>
          <button onClick={logout} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100">
            <LogOut className="size-4" /> Đăng xuất
          </button>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden" onClick={() => setOpen(false)} />}

      {/* Main */}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur lg:hidden">
          <button onClick={() => setOpen(true)} className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100" aria-label="Mở menu">
            <Menu className="size-6" />
          </button>
          <span className="font-semibold text-slate-900">SHMS</span>
        </header>
        <main className="mx-auto max-w-[1400px] p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
