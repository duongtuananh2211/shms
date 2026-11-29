"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { Badge, Button, Empty, Input, Modal, Spinner, type Tone } from "@/components/ui";
import { useApi } from "@/lib/client";
import { ageOf, formatDate, GENDER_LABELS } from "@/lib/format";

export type Patient = {
  id: number;
  code: string;
  fullName: string;
  dateOfBirth: string;
  gender: "MALE" | "FEMALE" | "OTHER";
  nationalId: string | null;
  phone: string | null;
  address: string | null;
  insuranceNumber: string | null;
  insuranceRate: number | null;
  insuranceExpiry: string | null;
};
export type Clinic = { id: number; code: string; name: string; room: string | null; slotCapacity: number };
export type Slot = { time: string; scheduledAt: string; booked: number; capacity: number; full: boolean };
export type Ticket = {
  id: number;
  number: number;
  status: "WAITING" | "CALLED" | "IN_PROGRESS" | "DONE" | "SKIPPED";
  createdAt: string;
  calledAt: string | null;
  clinic: { id: number; name: string; room: string | null };
  patient: { id: number; code: string; fullName: string };
};

export const TICKET_STATUS: Record<Ticket["status"], { label: string; tone: Tone }> = {
  WAITING: { label: "Đang chờ", tone: "yellow" },
  CALLED: { label: "Đã gọi", tone: "blue" },
  IN_PROGRESS: { label: "Đang khám", tone: "purple" },
  DONE: { label: "Xong", tone: "green" },
  SKIPPED: { label: "Bỏ qua", tone: "gray" },
};

export function useClinics() {
  const r = useApi<{ clinics: Clinic[] }>("/api/lookups");
  return r.data?.clinics ?? [];
}

export const dobText = (p: { dateOfBirth: string; gender: string }) => `${formatDate(p.dateOfBirth)} (${ageOf(p.dateOfBirth)} tuổi) · ${GENDER_LABELS[p.gender]}`;

/** Ô tìm và chọn bệnh nhân. */
export function PatientPicker({ value, onChange }: { value: Patient | null; onChange: (p: Patient | null) => void }) {
  const [text, setText] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setTerm(text.trim()), 250);
    return () => clearTimeout(t);
  }, [text]);
  const res = useApi<{ items: Patient[]; total: number }>(term.length >= 2 && !value ? `/api/patients?q=${encodeURIComponent(term)}&pageSize=6` : null);

  if (value) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2">
        <div>
          <div className="font-medium text-slate-900">{value.fullName} <span className="font-mono text-sm text-brand-700">{value.code}</span></div>
          <div className="text-sm text-slate-600">{dobText(value)}</div>
        </div>
        <Button size="sm" variant="secondary" onClick={() => onChange(null)}>Đổi</Button>
      </div>
    );
  }
  return (
    <div>
      <div className="relative">
        <Search className="absolute top-2.5 left-3 size-5 text-slate-400" />
        <Input className="pl-10" placeholder="Gõ tên, mã BN, CCCD, SĐT, số thẻ BHYT (tối thiểu 2 ký tự)" value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      {term.length >= 2 && (
        <div className="mt-2 max-h-60 overflow-y-auto rounded-lg border border-slate-200">
          {res.loading && !res.data ? (
            <div className="flex justify-center py-4"><Spinner /></div>
          ) : !res.data?.items.length ? (
            <Empty>Không tìm thấy bệnh nhân</Empty>
          ) : (
            res.data.items.map((p) => (
              <button key={p.id} type="button" onClick={() => onChange(p)} className="block w-full border-b border-slate-100 px-3 py-2 text-left last:border-0 hover:bg-slate-50">
                <span className="font-medium text-slate-900">{p.fullName}</span> <span className="font-mono text-sm text-brand-700">{p.code}</span>
                <span className="block text-sm text-slate-500">{dobText(p)}{p.phone ? ` · ${p.phone}` : ""}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

/** Hiển thị số thứ tự vừa cấp thật lớn (UC07). */
export function TicketModal({ ticket, onClose }: { ticket: Ticket | null; onClose: () => void }) {
  return (
    <Modal open={!!ticket} onClose={onClose} title="Đã cấp số thứ tự" size="sm" footer={<Button onClick={onClose}>Đóng</Button>}>
      {ticket && (
        <div className="text-center">
          <div className="text-sm text-slate-500">Số thứ tự</div>
          <div className="my-2 text-8xl font-bold tabular-nums text-brand-700">{ticket.number}</div>
          <div className="text-lg font-semibold text-slate-900">{ticket.clinic.name}</div>
          {ticket.clinic.room && <Badge tone="blue" className="mt-1">Phòng {ticket.clinic.room}</Badge>}
          <div className="mt-3 text-slate-700">{ticket.patient.fullName} <span className="font-mono text-sm text-slate-500">{ticket.patient.code}</span></div>
        </div>
      )}
    </Modal>
  );
}
