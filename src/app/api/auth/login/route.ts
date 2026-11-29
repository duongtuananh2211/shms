import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/server/db";
import { SESSION_COOKIE, signSession, sessionHours, MAX_FAILED_ATTEMPTS, LOCK_MINUTES } from "@/server/auth";
import { audit, clientIp } from "@/server/audit";
import { errorResponse, json, parseBody } from "@/server/api";

const schema = z.object({ username: z.string().trim().min(1), password: z.string().min(1) });

// UC01 Đăng nhập. TC01: đúng → vào trang chủ đúng vai trò. TC02: sai 5 lần → khóa 5 phút.
export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  try {
    const { username, password } = await parseBody(req, schema);
    const user = await prisma.user.findUnique({ where: { username }, include: { role: true } });
    const generic = "Tên đăng nhập hoặc mật khẩu không đúng";

    if (!user || !user.isActive) {
      await audit({ username, action: "LOGIN_FAILED", detail: { reason: user ? "inactive" : "unknown_user" }, ip });
      return json({ error: generic }, 401);
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const mins = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
      await audit({ userId: user.id, username, action: "LOGIN_LOCKED", ip });
      return json({ error: `Tài khoản đang tạm khóa do nhập sai nhiều lần. Thử lại sau ${mins} phút.`, lockedUntil: user.lockedUntil }, 423);
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      const attempts = user.failedAttempts + 1;
      const lock = attempts >= MAX_FAILED_ATTEMPTS;
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedAttempts: lock ? 0 : attempts,
          lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
        },
      });
      await audit({ userId: user.id, username, action: lock ? "ACCOUNT_LOCKED" : "LOGIN_FAILED", detail: { attempts }, ip });
      if (lock) {
        return json({ error: `Sai mật khẩu ${MAX_FAILED_ATTEMPTS} lần liên tiếp. Tài khoản bị tạm khóa ${LOCK_MINUTES} phút.` }, 423);
      }
      return json({ error: `${generic} (còn ${MAX_FAILED_ATTEMPTS - attempts} lần thử)` }, 401);
    }

    await prisma.user.update({ where: { id: user.id }, data: { failedAttempts: 0, lockedUntil: null, lastLoginAt: new Date() } });
    await audit({ userId: user.id, username, action: "LOGIN", ip });

    const token = await signSession(user.id);
    const res = json({ id: user.id, fullName: user.fullName, role: user.role.code });
    res.headers.append(
      "Set-Cookie",
      `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${sessionHours() * 3600}${process.env.COOKIE_SECURE === "true" ? "; Secure" : ""}`,
    );
    return res;
  } catch (e) {
    return errorResponse(e);
  }
}
