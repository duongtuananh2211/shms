import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { ZodError, type ZodType } from "zod";
import { SESSION_COOKIE, verifySession, loadSessionUser, type SessionUser } from "./auth";
import { audit, clientIp } from "./audit";
import { hasAnyPerm, type PermReq } from "@/lib/rbac";

// ───────── Lỗi nghiệp vụ ─────────

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}
export const badRequest = (msg: string, details?: unknown) => new HttpError(400, msg, details);
export const notFound = (msg = "Không tìm thấy dữ liệu") => new HttpError(404, msg);
export const conflict = (msg: string, details?: unknown) => new HttpError(409, msg, details);
export const forbidden = (msg = "Bạn không có quyền thực hiện chức năng này") => new HttpError(403, msg);

// ───────── Route wrapper ─────────

export type RouteCtx<P> = {
  req: NextRequest;
  user: SessionUser;
  params: P;
  ip: string | null;
};

type Options = {
  /**
   * Quyền yêu cầu. Một cặp ["pharmacy","manage"] hoặc danh sách cặp (chỉ cần thỏa một).
   * Bỏ trống = chỉ cần đăng nhập.
   */
  perm?: PermReq | PermReq[];
};

type Handler<P> = (ctx: RouteCtx<P>) => Promise<unknown>;

/**
 * Bọc một Route Handler: xác thực JWT, kiểm tra quyền (RBAC), chuẩn hóa lỗi.
 * - Trả về object/array → JSON 200. Trả về Response → giữ nguyên.
 * - Từ chối quyền → 403 và ghi nhật ký ACCESS_DENIED (TC03).
 *
 *   export const GET = route({ perm: ["reception", "view"] }, async ({ req, user }) => {...})
 *   export const PATCH = route<{ id: string }>({ perm: ["reception", "manage"] }, async ({ params }) => {...})
 */
export function route<P = Record<string, string>>(opts: Options, handler: Handler<P>) {
  return async (req: NextRequest, context: { params: Promise<P> }): Promise<Response> => {
    const ip = clientIp(req);
    try {
      const userId = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
      const user = userId ? await loadSessionUser(userId) : null;
      if (!user) return json({ error: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn" }, 401);

      if (opts.perm && !hasAnyPerm(user.permissions, opts.perm)) {
        await audit({
          userId: user.id,
          username: user.username,
          action: "ACCESS_DENIED",
          entity: "api",
          entityId: `${req.method} ${req.nextUrl.pathname}`,
          detail: { required: JSON.stringify(opts.perm), role: user.role },
          ip,
        });
        return json({ error: "Bạn không có quyền thực hiện chức năng này" }, 403);
      }

      const params = ((await context?.params) ?? {}) as P;
      const result = await handler({ req, user, params, ip });
      if (result instanceof Response) return result;
      return json(result ?? { ok: true }, 200);
    } catch (e) {
      return errorResponse(e);
    }
  };
}

export function json(data: unknown, status = 200) {
  return Response.json(data, { status });
}

export function errorResponse(e: unknown): Response {
  if (e instanceof HttpError) return json({ error: e.message, details: e.details }, e.status);
  if (e instanceof ZodError) {
    return json({ error: "Dữ liệu không hợp lệ", details: e.flatten().fieldErrors }, 400);
  }
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === "P2002") return json({ error: "Dữ liệu đã tồn tại", details: e.meta }, 409);
    if (e.code === "P2025") return json({ error: "Không tìm thấy dữ liệu" }, 404);
  }
  console.error("[api] lỗi không xác định", e);
  return json({ error: "Lỗi hệ thống, vui lòng thử lại" }, 500);
}

/** Đọc và kiểm tra body JSON bằng zod. */
export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw badRequest("Body phải là JSON hợp lệ");
  }
  return schema.parse(raw);
}

/** Đọc query string thành object (để parse bằng zod). */
/**
 * Query string thành object. Bỏ tham số rỗng (`?roleId=`) để bộ lọc "Tất cả" được hiểu là không lọc;
 * nếu giữ lại, `z.coerce.number()` sẽ đổi "" thành 0 và lọc ra danh sách rỗng.
 */
export function queryOf(req: NextRequest): Record<string, string> {
  return Object.fromEntries([...req.nextUrl.searchParams.entries()].filter(([, v]) => v !== ""));
}

/** Chuyển params id thành số nguyên dương hoặc ném 400. */
export function intId(value: string | undefined, name = "id"): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw badRequest(`${name} không hợp lệ`);
  return n;
}
