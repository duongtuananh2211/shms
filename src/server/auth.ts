import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { prisma } from "./db";
import type { RoleCode } from "@/lib/rbac";

export const SESSION_COOKIE = "shms_session";
export const MAX_FAILED_ATTEMPTS = 5; // TC02
export const LOCK_MINUTES = 5;

function secret() {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 32) throw new Error("JWT_SECRET chưa được cấu hình (tối thiểu 32 ký tự)");
  return new TextEncoder().encode(s);
}

export function sessionHours() {
  return Number(process.env.SESSION_HOURS ?? 8);
}

export async function signSession(userId: number): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(userId))
    .setIssuedAt()
    .setExpirationTime(`${sessionHours()}h`)
    .sign(secret());
}

export async function verifySession(token: string | undefined): Promise<number | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    const id = Number(payload.sub);
    return Number.isInteger(id) ? id : null;
  } catch {
    return null;
  }
}

export type SessionUser = {
  id: number;
  username: string;
  fullName: string;
  role: RoleCode;
  roleName: string;
  permissions: string[];
  clinicId: number | null;
  wardId: number | null;
};

/** Nạp người dùng và quyền hiện tại từ CSDL (quyền thay đổi có hiệu lực ngay). */
export async function loadSessionUser(userId: number): Promise<SessionUser | null> {
  const u = await prisma.user.findUnique({
    where: { id: userId },
    include: { role: { include: { permissions: { include: { permission: true } } } } },
  });
  if (!u || !u.isActive) return null;
  return {
    id: u.id,
    username: u.username,
    fullName: u.fullName,
    role: u.role.code as RoleCode,
    roleName: u.role.name,
    permissions: u.role.permissions.map((rp) => rp.permission.code),
    clinicId: u.clinicId,
    wardId: u.wardId,
  };
}

/** Dùng trong Server Component / layout. */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const id = await verifySession(jar.get(SESSION_COOKIE)?.value);
  return id ? loadSessionUser(id) : null;
}
