import { NextResponse, type NextRequest } from "next/server";

// Kiểm tra lạc quan: chưa có cookie phiên thì chuyển về trang đăng nhập.
// Xác thực và phân quyền thật sự nằm ở Route Handler (route()) và PageGuard.
export function proxy(req: NextRequest) {
  const hasSession = req.cookies.has("shms_session");
  if (!hasSession) {
    const url = new URL("/login", req.url);
    if (req.nextUrl.pathname !== "/") url.searchParams.set("next", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // Bỏ qua API, trang đăng nhập, tài nguyên tĩnh
  matcher: ["/((?!api|login|_next/static|_next/image|favicon.ico|.*\\.(?:png|svg|jpg|ico)$).*)"],
};
