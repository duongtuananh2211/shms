import Link from "next/link";
import { ShieldX } from "lucide-react";

export function Forbidden({ message = "Bạn không có quyền truy cập chức năng này." }: { message?: string }) {
  return (
    <div className="mx-auto mt-16 max-w-md rounded-xl border border-red-200 bg-white p-8 text-center shadow-sm">
      <ShieldX className="mx-auto size-12 text-red-500" />
      <h1 className="mt-3 text-xl font-semibold text-slate-900">Từ chối truy cập</h1>
      <p className="mt-2 text-slate-600">{message}</p>
      <p className="mt-1 text-sm text-slate-500">Lần truy cập này đã được ghi vào nhật ký hệ thống.</p>
      <Link href="/" className="mt-5 inline-flex h-10 items-center rounded-lg bg-brand-600 px-4 font-medium text-white hover:bg-brand-700">
        Về trang chủ
      </Link>
    </div>
  );
}
