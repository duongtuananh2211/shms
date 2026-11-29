"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PlayCircle, SkipForward, Stethoscope } from "lucide-react";
import { Alert, Badge, Button, Card, Empty, Loading, PageHeader, Select } from "@/components/ui";
import { useToast } from "@/components/toast";
import { useCan, useSession } from "@/components/session";
import { api, errMsg, useApi } from "@/lib/client";
import { ageOf, dateKey, formatTime, GENDER_LABELS } from "@/lib/format";
import type { EncounterRow, Lookups, Patient } from "@/components/encounters/types";

type Ticket = { id: number; number: number; status: string; createdAt: string; patient: Patient };

// UC09: hàng đợi phòng khám và danh sách phiếu khám của bác sĩ
export default function EncountersPage() {
  const session = useSession();
  const can = useCan();
  const canManage = can("encounters", "manage");
  const router = useRouter();
  const toast = useToast();
  const today = dateKey();

  const lookups = useApi<Lookups>("/api/lookups");
  const [clinicSel, setClinicSel] = useState<string>("");
  const clinicId = clinicSel || (session.clinicId ? String(session.clinicId) : lookups.data?.clinics[0] ? String(lookups.data.clinics[0].id) : "");

  const queue = useApi<Ticket[]>(clinicId ? `/api/queue?clinicId=${clinicId}&date=${today}&status=WAITING` : null, { refreshInterval: 5000 });
  const scope = canManage ? "mine" : "all";
  const inProgress = useApi<EncounterRow[]>(`/api/encounters?scope=${scope}&status=IN_PROGRESS`, { refreshInterval: 10000 });
  const completed = useApi<EncounterRow[]>(`/api/encounters?scope=${scope}&status=COMPLETED&date=${today}`, { refreshInterval: 15000 });
  const [busyId, setBusyId] = useState<number | null>(null);

  async function call(t: Ticket) {
    setBusyId(t.id);
    try {
      const enc = await api<{ id: number }>("/api/encounters", { body: { ticketId: t.id } });
      router.push(`/encounters/${enc.id}`);
    } catch (e) {
      toast.error(errMsg(e));
      void queue.reload();
      setBusyId(null);
    }
  }

  async function skip(t: Ticket) {
    setBusyId(t.id);
    try {
      await api(`/api/queue/${t.id}`, { method: "PATCH", body: { status: "SKIPPED" } });
      toast.success(`Đã bỏ qua số ${t.number}`);
      await queue.reload();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusyId(null);
    }
  }

  const tickets = queue.data ?? [];

  return (
    <div>
      <PageHeader title="Khám bệnh" subtitle={canManage ? "Gọi bệnh nhân vào khám, lập phiếu khám, chẩn đoán và kê đơn" : "Danh sách phiếu khám (chỉ xem)"} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card
          title="Hàng đợi phòng khám"
          bodyClassName="p-0"
          actions={
            <Select value={clinicId} onChange={(e) => setClinicSel(e.target.value)} className="w-56" aria-label="Phòng khám">
              {(lookups.data?.clinics ?? []).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
          }
        >
          {queue.error ? (
            <div className="p-4"><Alert tone="red">{queue.error.message}</Alert></div>
          ) : !clinicId || !queue.data ? (
            <Loading />
          ) : tickets.length === 0 ? (
            <Empty>Không có bệnh nhân đang chờ</Empty>
          ) : (
            <ul className="divide-y divide-slate-100">
              {tickets.map((t) => (
                <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-xl font-semibold tabular-nums text-brand-700">{t.number}</div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-slate-900">{t.patient.fullName}</div>
                    <div className="text-sm text-slate-500">
                      {t.patient.code} · {ageOf(t.patient.dateOfBirth)} tuổi · {GENDER_LABELS[t.patient.gender]} · lấy số {formatTime(t.createdAt)}
                    </div>
                  </div>
                  {canManage && (
                    <div className="flex shrink-0 gap-2">
                      <Button size="sm" onClick={() => call(t)} loading={busyId === t.id}><PlayCircle className="size-4" /> Gọi vào khám</Button>
                      <Button size="sm" variant="secondary" onClick={() => skip(t)} disabled={busyId === t.id}><SkipForward className="size-4" /> Bỏ qua</Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-5">
          <Card title={canManage ? "Đang khám" : "Đang khám (toàn viện)"} bodyClassName="p-0">
            <EncounterList rows={inProgress.data} error={inProgress.error?.message} empty="Chưa có ca nào đang khám" showDoctor={!canManage} />
          </Card>
          <Card title="Đã khám hôm nay" bodyClassName="p-0">
            <EncounterList rows={completed.data} error={completed.error?.message} empty="Chưa có ca nào hoàn tất hôm nay" showDoctor={!canManage} />
          </Card>
        </div>
      </div>
    </div>
  );
}

function EncounterList({ rows, error, empty, showDoctor }: { rows?: EncounterRow[]; error?: string; empty: string; showDoctor: boolean }) {
  if (error) return <div className="p-4"><Alert tone="red">{error}</Alert></div>;
  if (!rows) return <Loading />;
  if (rows.length === 0) return <Empty>{empty}</Empty>;
  return (
    <ul className="divide-y divide-slate-100">
      {rows.map((e) => (
        <li key={e.id}>
          <Link href={`/encounters/${e.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
            <Stethoscope className="size-5 shrink-0 text-slate-400" />
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium text-slate-900">{e.patient.fullName} <span className="font-normal text-slate-500">· {e.code}</span></div>
              <div className="truncate text-sm text-slate-500">
                {e.diagnosis ? `${e.diagnosis.code} - ${e.diagnosis.name}` : "Chưa có chẩn đoán"}
                {showDoctor && ` · ${e.doctor.fullName}`}
              </div>
            </div>
            <Badge tone={e.status === "COMPLETED" ? "green" : "blue"}>{e.status === "COMPLETED" ? "Đã khám" : "Đang khám"}</Badge>
          </Link>
        </li>
      ))}
    </ul>
  );
}
