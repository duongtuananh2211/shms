"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useApi } from "@/lib/client";
import { dateKey } from "@/lib/format";
import { useEffect, useState } from "react";

type Display = {
  date: string;
  clinics: { clinicId: number; name: string; room: string | null; current: number | null; next: number[]; waiting: number }[];
};

function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  return <span className="tabular-nums">{now ? now.toLocaleTimeString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : ""}</span>;
}

// UC08 Màn hình gọi số cho TV phòng chờ
export default function QueueDisplayPage() {
  const { data, error } = useApi<Display>(`/api/queue/display?date=${dateKey()}`, { refreshInterval: 5000 });

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-slate-900 p-6 text-white">
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/reception" className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm text-slate-300 hover:bg-slate-800"><ArrowLeft className="size-4" /> Quay lại</Link>
          <h1 className="text-3xl font-bold tracking-wide">GỌI SỐ KHÁM BỆNH</h1>
        </div>
        <div className="text-3xl font-semibold text-slate-200"><Clock /></div>
      </div>
      {error && <div className="mb-4 rounded-lg bg-red-900/60 px-4 py-2 text-red-100">Mất kết nối, đang thử lại…</div>}
      <div className="grid gap-6 md:grid-cols-2">
        {data?.clinics.map((c) => (
          <section key={c.clinicId} className="rounded-2xl border border-slate-700 bg-slate-800 p-6">
            <header className="flex items-baseline justify-between">
              <h2 className="text-2xl font-semibold">{c.name}</h2>
              {c.room && <span className="text-xl text-slate-400">Phòng {c.room}</span>}
            </header>
            <div className="mt-4 text-center">
              <div className="text-lg tracking-widest text-emerald-300 uppercase">Đang khám</div>
              <div className={`text-[9rem] leading-none font-black tabular-nums ${c.current ? "text-emerald-400" : "text-slate-600"}`}>{c.current ?? "—"}</div>
            </div>
            <div className="mt-4 border-t border-slate-700 pt-4">
              <div className="text-lg text-slate-400">Mời tiếp theo</div>
              <div className="mt-2 flex min-h-14 flex-wrap gap-3">
                {c.next.length ? c.next.map((n) => (
                  <span key={n} className="rounded-xl bg-slate-700 px-5 py-2 text-4xl font-bold tabular-nums text-amber-300">{n}</span>
                )) : <span className="text-xl text-slate-500">Không có người chờ</span>}
              </div>
              <div className="mt-3 text-xl text-slate-300">Đang chờ: <b className="text-2xl text-white">{c.waiting}</b> người</div>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
