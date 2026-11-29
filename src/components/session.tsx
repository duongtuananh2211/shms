"use client";

import { createContext, useContext, type ReactNode } from "react";
import { hasAnyPerm, hasPerm, type Fn, type Level, type PermReq, type RoleCode } from "@/lib/rbac";

export type ClientSession = {
  id: number;
  username: string;
  fullName: string;
  role: RoleCode;
  roleName: string;
  permissions: string[];
  clinicId: number | null;
  wardId: number | null;
};

const Ctx = createContext<ClientSession | null>(null);

export function SessionProvider({ user, children }: { user: ClientSession; children: ReactNode }) {
  return <Ctx.Provider value={user}>{children}</Ctx.Provider>;
}

export function useSession(): ClientSession {
  const s = useContext(Ctx);
  if (!s) throw new Error("useSession phải dùng bên trong SessionProvider");
  return s;
}

/** const can = useCan(); can("pharmacy", "manage") */
export function useCan() {
  const s = useSession();
  return (fn: Fn, level: Level = "view") => hasPerm(s.permissions, fn, level);
}

/** Chỉ hiển thị children khi người dùng có quyền. */
export function Can({ perm, children, fallback = null }: { perm: PermReq | PermReq[]; children: ReactNode; fallback?: ReactNode }) {
  const s = useSession();
  return <>{hasAnyPerm(s.permissions, perm) ? children : fallback}</>;
}
