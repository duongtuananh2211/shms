import type { Prisma } from "@prisma/client";
import { prisma, type Db } from "./db";

export type AuditInput = {
  userId?: number | null;
  username?: string | null;
  action: string;
  entity?: string;
  entityId?: string | number;
  detail?: Prisma.InputJsonValue;
  ip?: string | null;
};

/** Ghi nhật ký truy cập. Không bao giờ làm hỏng nghiệp vụ chính nếu ghi lỗi. */
export async function audit(input: AuditInput, db: Db = prisma): Promise<void> {
  try {
    await db.auditLog.create({
      data: {
        userId: input.userId ?? null,
        username: input.username ?? null,
        action: input.action,
        entity: input.entity,
        entityId: input.entityId != null ? String(input.entityId) : undefined,
        detail: input.detail,
        ip: input.ip ?? null,
      },
    });
  } catch (e) {
    console.error("[audit] ghi nhật ký thất bại", e);
  }
}

export function clientIp(req: Request): string | null {
  const fwd = req.headers.get("x-forwarded-for");
  return fwd ? fwd.split(",")[0].trim() : req.headers.get("x-real-ip");
}
