"use client";

import { useState } from "react";
import { ExternalLink, RotateCcw, SkipForward } from "lucide-react";
import Link from "next/link";
import { Badge, Button, Card, Empty, Loading, Select, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { useToast } from "@/components/toast";
import { useCan, useSession } from "@/components/session";
import { api, errMsg, useApi } from "@/lib/client";
import { ageOf, dateKey, formatTime, GENDER_LABELS } from "@/lib/format";
import { TICKET_STATUS, useClinics, type Ticket } from "./shared";

type Row = Ticket & { patient: Ticket["patient"] & { dateOfBirth: string; gender: string; insuranceRate: number | null } };

type View = "active" | "done" | "skipped";
const VIEW_STATUSES: Record<View, Ticket["status"][]> = {
  active: ["WAITING", "CALLED", "IN_PROGRESS"],
  done: ["DONE"],
  skipped: ["SKIPPED"],
};
const EMPTY_TEXT: Record<View, string> = {
  active: "Không còn bệnh nhân nào đang chờ hoặc đang khám",
  done: "Chưa có bệnh nhân nào khám xong hôm nay",
  skipped: "Không có số nào bị bỏ qua",
};

export function QueueTab() {
  const toast = useToast();
  const me = useSession();
  const can = useCan();
  const canManage = can("reception", "manage") || can("encounters", "manage");
  const clinics = useClinics();
  const [sel, setSel] = useState(me.clinicId ? String(me.clinicId) : "");
  const clinicId = sel || (clinics[0] ? String(clinics[0].id) : "");
  const list = useApi<Row[]>(clinicId ? `/api/queue?clinicId=${clinicId}&date=${dateKey()}` : null, { refreshInterval: 5000 });

  async function setStatus(t: Row, status: "SKIPPED" | "WAITING") {
    try {
      await api(`/api/queue/${t.id}`, { method: "PATCH", body: { status } });
      toast.success(status === "SKIPPED" ? `Đã bỏ qua số ${t.number}` : `Đã khôi phục số ${t.number}`);
      void list.reload();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  const count = (s: Ticket["status"]) => list.data?.filter((t) => t.status === s).length ?? 0;

  // Mặc định chỉ hiện số còn đang xử lý; số đã khám xong / bỏ qua xem riêng
  const [view, setView] = useState<View>("active");
  const rows = list.data?.filter((t) => VIEW_STATUSES[view].includes(t.status)) ?? [];
  const views: { key: View; label: string; n: number; tone: string }[] = [
    { key: "active", label: "Đang chờ / đang khám", n: count("WAITING") + count("CALLED") + count("IN_PROGRESS"), tone: "border-amber-300 bg-amber-50 text-amber-800" },
    { key: "done", label: "Đã khám xong", n: count("DONE"), tone: "border-emerald-300 bg-emerald-50 text-emerald-800" },
    { key: "skipped", label: "Bỏ qua", n: count("SKIPPED"), tone: "border-slate-300 bg-slate-100 text-slate-700" },
  ];

  return (
    <Card
      title="Hàng chờ hôm nay"
      bodyClassName="p-0"
      actions={<Link href="/reception/display" target="_blank" className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline"><ExternalLink className="size-4" /> Màn hình gọi số (TV)</Link>}
    >
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-3">
        <Select className="w-64" value={clinicId} onChange={(e) => setSel(e.target.value)}>
          {clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <div className="flex flex-wrap gap-2 text-sm" role="tablist" aria-label="Lọc theo trạng thái">
          {views.map((v) => (
            <button
              key={v.key}
              role="tab"
              aria-selected={view === v.key}
              onClick={() => setView(v.key)}
              className={`rounded-full border px-3 py-1 font-medium transition-colors ${view === v.key ? v.tone : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"}`}
            >
              {v.label}: {v.n}
            </button>
          ))}
        </div>
        <span className="ml-auto text-xs text-slate-400">Tự làm mới mỗi 5 giây</span>
      </div>
      {list.loading && !list.data ? <Loading /> : !rows.length ? <Empty>{list.data?.length ? EMPTY_TEXT[view] : "Chưa có số thứ tự nào hôm nay"}</Empty> : (
        <Table>
          <THead><tr><Th>Số</Th><Th>Bệnh nhân</Th><Th>Tuổi / giới</Th><Th>BHYT</Th><Th>Giờ lấy số</Th><Th>Trạng thái</Th>{canManage && <Th className="text-right">Thao tác</Th>}</tr></THead>
          <TBody>
            {rows.map((t) => (
              <Tr key={t.id}>
                <Td className="text-2xl font-bold tabular-nums text-brand-700">{t.number}</Td>
                <Td><span className="font-medium text-slate-900">{t.patient.fullName}</span> <span className="font-mono text-sm text-slate-500">{t.patient.code}</span></Td>
                <Td>{ageOf(t.patient.dateOfBirth)} · {GENDER_LABELS[t.patient.gender]}</Td>
                <Td>{t.patient.insuranceRate ? `${t.patient.insuranceRate}%` : "—"}</Td>
                <Td className="tabular-nums">{formatTime(t.createdAt).slice(0, 5)}</Td>
                <Td><Badge tone={TICKET_STATUS[t.status].tone}>{TICKET_STATUS[t.status].label}</Badge></Td>
                {canManage && (
                  <Td className="text-right">
                    {(t.status === "WAITING" || t.status === "CALLED") && <Button size="sm" variant="secondary" onClick={() => setStatus(t, "SKIPPED")}><SkipForward className="size-4" /> Bỏ qua</Button>}
                    {t.status === "SKIPPED" && <Button size="sm" variant="secondary" onClick={() => setStatus(t, "WAITING")}><RotateCcw className="size-4" /> Khôi phục</Button>}
                  </Td>
                )}
              </Tr>
            ))}
          </TBody>
        </Table>
      )}
    </Card>
  );
}
