"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Pill, Search, Trash2 } from "lucide-react";
import { Alert, Badge, Button, Card, Empty, Input, Textarea } from "@/components/ui";
import { useToast } from "@/components/toast";
import { ApiError, api, errMsg, useApi } from "@/lib/client";
import { formatMoney } from "@/lib/format";
import type { Prescription } from "./types";

// UC11 Kê đơn thuốc

export type RxRow = { medicineId: number; name: string; unit: string; price: number; quantity: string; dosage: string };
export type RxDraft = { rows: RxRow[]; note: string };

type MedicineHit = { id: number; code: string; name: string; activeIngredient: string | null; unit: string; price: number; available: number };
type Shortage = { medicineId: number; name: string; requested: number; available: number };

export function rxFromPrescription(p: Prescription | null): RxDraft {
  return {
    note: p?.note ?? "",
    rows: (p?.items ?? []).map((i) => ({ medicineId: i.medicineId, name: i.medicine.name, unit: i.medicine.unit, price: i.unitPrice, quantity: String(i.quantity), dosage: i.dosage })),
  };
}

const RX_STATUS = {
  PENDING: { label: "Chờ cấp thuốc", tone: "yellow" },
  DISPENSED: { label: "Đã cấp thuốc", tone: "green" },
  CANCELLED: { label: "Đã hủy", tone: "gray" },
} as const;

export function PrescriptionSection({
  encounterId,
  prescription,
  canEdit,
  draft,
  onDraft,
  onSaved,
}: {
  encounterId: number;
  prescription: Prescription | null;
  canEdit: boolean;
  draft: RxDraft;
  onDraft: (d: RxDraft) => void;
  onSaved: (p: Prescription | null) => void;
}) {
  const toast = useToast();
  const editable = canEdit && (!prescription || prescription.status === "PENDING");
  const { rows, note } = draft;

  // Tồn kho khả dụng: nạp một lần để cảnh báo ngay trên từng dòng, cộng thêm kết quả tìm kiếm
  const stockList = useApi<MedicineHit[]>(editable ? "/api/medicines?limit=500" : null);
  const [found, setFound] = useState<MedicineHit[]>([]);
  const stock = new Map<number, number>();
  for (const m of stockList.data ?? []) stock.set(m.id, m.available);
  for (const m of found) stock.set(m.id, m.available);

  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [hits, setHits] = useState<MedicineHit[]>([]);
  const [searchFailed, setSearchFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [shortages, setShortages] = useState<Map<number, Shortage>>(new Map());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !q.trim()) return;
    let cancelled = false;
    const t = setTimeout(() => {
      api<MedicineHit[]>(`/api/medicines?q=${encodeURIComponent(q.trim())}&limit=10`).then(
        (r) => {
          if (cancelled) return;
          setHits(r);
          setFound((f) => [...f, ...r]);
          setSearchFailed(false);
        },
        () => !cancelled && setSearchFailed(true),
      );
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q, open]);

  function update(next: Partial<RxDraft>) {
    setShortages(new Map());
    setError(null);
    onDraft({ ...draft, ...next });
  }
  const setRow = (id: number, patch: Partial<RxRow>) => update({ rows: rows.map((r) => (r.medicineId === id ? { ...r, ...patch } : r)) });

  function add(m: MedicineHit) {
    setQ("");
    setOpen(false);
    if (rows.some((r) => r.medicineId === m.id)) {
      toast.info(`${m.name} đã có trong đơn`);
      return;
    }
    update({ rows: [...rows, { medicineId: m.id, name: m.name, unit: m.unit, price: m.price, quantity: "1", dosage: "" }] });
  }

  async function save() {
    setError(null);
    setShortages(new Map());
    for (const r of rows) {
      const n = Number(r.quantity);
      if (!Number.isInteger(n) || n <= 0) return setError(`Số lượng của "${r.name}" phải là số nguyên lớn hơn 0`);
      if (!r.dosage.trim()) return setError(`Nhập liều dùng cho "${r.name}"`);
    }
    setSaving(true);
    try {
      const res = await api<{ deleted: boolean; prescription: Prescription | null }>(`/api/encounters/${encounterId}/prescription`, {
        method: "PUT",
        body: { items: rows.map((r) => ({ medicineId: r.medicineId, quantity: Number(r.quantity), dosage: r.dosage.trim() })), note: note.trim() || null },
      });
      onSaved(res.prescription);
      toast.success(res.deleted ? "Đã xóa đơn thuốc" : "Đã lưu đơn thuốc");
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        const list = (e.details as { shortages?: Shortage[] } | undefined)?.shortages;
        if (list?.length) {
          setShortages(new Map(list.map((s) => [s.medicineId, s])));
          setError(`${e.message}. Xem các dòng thuốc được đánh dấu bên dưới.`);
          return;
        }
      }
      setError(errMsg(e));
    } finally {
      setSaving(false);
    }
  }

  async function cancelRx() {
    if (!window.confirm("Hủy đơn thuốc này? Sau khi hủy không thể kê lại trong lượt khám này.")) return;
    setSaving(true);
    try {
      const p = await api<Prescription>(`/api/encounters/${encounterId}/prescription`, { method: "DELETE" });
      onSaved(p);
      toast.success("Đã hủy đơn thuốc");
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setSaving(false);
    }
  }

  const total = rows.reduce((a, r) => a + (Number(r.quantity) || 0) * r.price, 0);

  return (
    <Card
      title={<span className="flex items-center gap-2"><Pill className="size-5 text-brand-600" /> Đơn thuốc {prescription && <span className="text-sm font-normal text-slate-500">{prescription.code}</span>}</span>}
      actions={prescription && <Badge tone={RX_STATUS[prescription.status].tone}>{RX_STATUS[prescription.status].label}</Badge>}
    >
      {error && <Alert tone="red" className="mb-3">{error}</Alert>}

      {editable && (
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-3 top-3 size-4 text-slate-400" />
          <Input
            className="pl-9"
            placeholder="Tìm thuốc theo tên hoặc hoạt chất để thêm vào đơn"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            autoComplete="off"
          />
          {open && q.trim() && (
            <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
              {searchFailed && <li className="px-3 py-2 text-sm text-red-600">Không tải được danh mục thuốc</li>}
              {!searchFailed && hits.length === 0 && <li className="px-3 py-2 text-sm text-slate-400">Không tìm thấy thuốc</li>}
              {hits.map((m) => (
                <li key={m.id}>
                  <button type="button" className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-brand-50 disabled:opacity-50" disabled={m.available <= 0} onMouseDown={(e) => e.preventDefault()} onClick={() => add(m)}>
                    <span className="min-w-0 flex-1">
                      <span className="block text-slate-900">{m.name}</span>
                      <span className="block text-xs text-slate-500">{m.activeIngredient ?? m.code} · {formatMoney(m.price)}/{m.unit}</span>
                    </span>
                    <Badge tone={m.available <= 0 ? "red" : m.available < 50 ? "yellow" : "green"}>
                      {m.available <= 0 ? "Hết hàng" : `Còn ${m.available} ${m.unit}`}
                    </Badge>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {rows.length === 0 ? (
        <Empty>{editable ? "Chưa có thuốc trong đơn. Tìm thuốc ở ô phía trên." : "Không có đơn thuốc"}</Empty>
      ) : (
        <div className="space-y-2">
          {rows.map((r) => {
            const qty = Number(r.quantity);
            const avail = stock.get(r.medicineId);
            const sh = shortages.get(r.medicineId);
            const over = editable && avail !== undefined && qty > avail;
            return (
              <div key={r.medicineId} className={`rounded-lg border p-3 ${sh || over ? "border-red-300 bg-red-50/50" : "border-slate-200"}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-slate-900">{r.name}</span>
                  <span className="text-sm text-slate-500">{formatMoney(r.price)}/{r.unit}</span>
                  {editable && avail !== undefined && <Badge tone={avail <= 0 ? "red" : "gray"}>Tồn khả dụng: {avail}</Badge>}
                  {editable && (
                    <button type="button" className="ml-auto rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label={`Bỏ ${r.name} khỏi đơn`} onClick={() => update({ rows: rows.filter((x) => x.medicineId !== r.medicineId) })}>
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>
                <div className="mt-2 grid gap-2 sm:grid-cols-[8rem_1fr]">
                  {editable ? (
                    <>
                      <label className="flex items-center gap-2 text-sm text-slate-600">
                        SL
                        <Input type="number" min={1} step={1} value={r.quantity} onChange={(e) => setRow(r.medicineId, { quantity: e.target.value })} aria-label={`Số lượng ${r.name}`} />
                      </label>
                      <Input placeholder="Liều dùng, ví dụ: Sáng 1 viên, tối 1 viên sau ăn" value={r.dosage} onChange={(e) => setRow(r.medicineId, { dosage: e.target.value })} aria-label={`Liều dùng ${r.name}`} />
                    </>
                  ) : (
                    <>
                      <div className="text-slate-700">SL: <b>{r.quantity}</b> {r.unit}</div>
                      <div className="text-slate-700">{r.dosage}</div>
                    </>
                  )}
                </div>
                {(sh || over) && (
                  <div className="mt-2 flex items-center gap-1 text-sm font-medium text-red-700">
                    <AlertTriangle className="size-4" />
                    {sh ? `Không đủ thuốc trong kho: cần ${sh.requested}, chỉ còn ${sh.available}` : `Số lượng vượt tồn kho khả dụng (${avail})`}
                  </div>
                )}
              </div>
            );
          })}
          <div className="text-right text-sm text-slate-600">Tạm tính: <b className="text-slate-900">{formatMoney(total)}</b></div>
        </div>
      )}

      {(editable || note) && (
        <div className="mt-3">
          {editable ? <Textarea rows={2} placeholder="Lời dặn của bác sĩ (tùy chọn)" value={note} onChange={(e) => update({ note: e.target.value })} /> : <div className="text-slate-700">Lời dặn: {note}</div>}
        </div>
      )}

      {editable && (
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          {prescription && prescription.status === "PENDING" && (
            <Button variant="secondary" className="text-red-600" onClick={cancelRx} disabled={saving}>Hủy đơn</Button>
          )}
          <Button onClick={save} loading={saving} disabled={rows.length === 0 && !prescription}>Lưu đơn</Button>
        </div>
      )}
    </Card>
  );
}
