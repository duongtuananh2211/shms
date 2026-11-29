"use client";

import { useState } from "react";
import { CalendarPlus, Check, X } from "lucide-react";
import { Alert, Badge, Button, Card, Empty, Field, Input, Loading, Modal, Select, Table, TBody, Td, Textarea, Th, THead, Tr, cn, type Tone } from "@/components/ui";
import { useToast } from "@/components/toast";
import { useCan, useSession } from "@/components/session";
import { api, ApiError, errMsg, useApi } from "@/lib/client";
import { dateKey, formatTime } from "@/lib/format";
import { PatientPicker, TicketModal, useClinics, type Patient, type Slot, type Ticket } from "./shared";

type Appointment = {
  id: number;
  scheduledAt: string;
  status: "BOOKED" | "CHECKED_IN" | "CANCELLED" | "NO_SHOW";
  reason: string | null;
  patient: { id: number; code: string; fullName: string; phone: string | null };
  clinic: { id: number; name: string; room: string | null };
  ticket: { id: number; number: number } | null;
};
const STATUS: Record<Appointment["status"], { label: string; tone: Tone }> = {
  BOOKED: { label: "Đã đặt", tone: "blue" },
  CHECKED_IN: { label: "Đã check-in", tone: "green" },
  CANCELLED: { label: "Đã hủy", tone: "gray" },
  NO_SHOW: { label: "Vắng mặt", tone: "yellow" },
};

const isPast = (s: { scheduledAt: string }) => new Date(s.scheduledAt).getTime() < Date.now();

function SlotGrid({ slots, selected, onPick, disablePast = true }: { slots: Slot[] | undefined; selected?: string; onPick?: (s: Slot) => void; disablePast?: boolean }) {
  if (!slots) return <Loading />;
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-5">
      {slots.map((s) => {
        const disabled = s.full || (disablePast && isPast(s));
        return (
          <button
            key={s.time}
            type="button"
            disabled={disabled || !onPick}
            onClick={() => onPick?.(s)}
            title={s.full ? "Khung giờ đã đầy" : undefined}
            className={cn(
              "rounded-lg border px-3 py-2 text-left transition-colors",
              s.full ? "border-red-200 bg-red-50 text-red-700" : isPast(s) && disablePast ? "border-slate-200 bg-slate-50 text-slate-400" : "border-slate-300 bg-white text-slate-800",
              !disabled && onPick && "hover:border-brand-500 hover:bg-brand-50",
              selected === s.scheduledAt && "border-brand-600 bg-brand-50 ring-2 ring-brand-500/30",
              (disabled || !onPick) && "cursor-default",
            )}
          >
            <div className="font-semibold tabular-nums">{s.time}</div>
            <div className="text-xs">{s.full ? "Đầy" : "Đã đặt"} {s.booked}/{s.capacity}</div>
          </button>
        );
      })}
    </div>
  );
}

function BookingModal({ initialPatient, initialClinicId, initialDate, initialSlot, onClose, onBooked }: {
  initialPatient: Patient | null;
  initialClinicId: string;
  initialDate: string;
  initialSlot?: string;
  onClose: () => void;
  onBooked: () => void;
}) {
  const toast = useToast();
  const clinics = useClinics();
  const [patient, setPatient] = useState<Patient | null>(initialPatient);
  const [clinicId, setClinicId] = useState(initialClinicId);
  const [date, setDate] = useState(initialDate);
  const [slot, setSlot] = useState<string>(initialSlot ?? "");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [suggestions, setSuggestions] = useState<Slot[] | null>(null);
  const slots = useApi<Slot[]>(clinicId && date ? `/api/appointments/slots?clinicId=${clinicId}&date=${date}` : null);

  async function save() {
    if (!patient || !clinicId || !slot) return;
    setSaving(true);
    setSuggestions(null);
    try {
      await api("/api/appointments", { body: { patientId: patient.id, clinicId: Number(clinicId), scheduledAt: slot, reason: reason || undefined } });
      toast.success("Đã đặt lịch khám");
      onBooked();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && (e.details as { suggestions?: Slot[] } | undefined)?.suggestions) {
        setSuggestions((e.details as { suggestions: Slot[] }).suggestions);
        setSlot("");
        void slots.reload();
        toast.error(e.message);
      } else {
        toast.error(errMsg(e));
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Đặt lịch khám"
      footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button loading={saving} disabled={!patient || !clinicId || !slot} onClick={save}>Đặt lịch</Button></>}
    >
      <div className="space-y-4">
        <Field label="Bệnh nhân" required><PatientPicker value={patient} onChange={setPatient} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phòng khám" required>
            <Select value={clinicId} onChange={(e) => { setClinicId(e.target.value); setSlot(""); setSuggestions(null); }}>
              <option value="">— Chọn phòng khám —</option>
              {clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="Ngày khám" required>
            <Input type="date" min={dateKey()} value={date} onChange={(e) => { setDate(e.target.value); setSlot(""); setSuggestions(null); }} />
          </Field>
        </div>
        <Field label="Khung giờ (30 phút)" required>
          {clinicId && date ? <SlotGrid slots={slots.data} selected={slot} onPick={(s) => { setSlot(s.scheduledAt); setSuggestions(null); }} /> : <div className="text-sm text-slate-500">Chọn phòng khám và ngày để xem khung giờ</div>}
        </Field>
        {suggestions && (
          <Alert tone="yellow" title="Khung giờ đã đầy">
            {suggestions.length ? (
              <div className="mt-2">
                <div className="mb-2 text-sm">Các khung giờ còn trống gần nhất:</div>
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((s) => (
                    <Button key={s.time} size="sm" variant="secondary" onClick={() => { setSlot(s.scheduledAt); setSuggestions(null); }}>{s.time} ({s.booked}/{s.capacity})</Button>
                  ))}
                </div>
              </div>
            ) : <div>Không còn khung giờ trống trong ngày này, vui lòng chọn ngày khác.</div>}
          </Alert>
        )}
        <Field label="Lý do khám"><Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

export function AppointmentsTab({ initialPatient, onPatientConsumed }: { initialPatient: Patient | null; onPatientConsumed: () => void }) {
  const toast = useToast();
  const me = useSession();
  const canManage = useCan()("reception", "manage");
  const clinics = useClinics();
  const today = dateKey();
  const [date, setDate] = useState(today);
  const [clinicSel, setClinicSel] = useState<string>(me.clinicId ? String(me.clinicId) : "");
  const clinicId = clinicSel || (clinics[0] ? String(clinics[0].id) : "");
  const [booking, setBooking] = useState<{ patient: Patient | null; slot?: string } | null>(initialPatient ? { patient: initialPatient } : null);
  const [ticket, setTicket] = useState<Ticket | null>(null);

  const slots = useApi<Slot[]>(clinicId ? `/api/appointments/slots?clinicId=${clinicId}&date=${date}` : null, { refreshInterval: 15000 });
  const appts = useApi<Appointment[]>(clinicId ? `/api/appointments?date=${date}&clinicId=${clinicId}` : null, { refreshInterval: 15000 });

  const closeBooking = () => {
    setBooking(null);
    onPatientConsumed();
  };
  const reloadAll = () => {
    void slots.reload();
    void appts.reload();
  };

  async function checkIn(a: Appointment) {
    try {
      const r = await api<{ ticket: Ticket }>(`/api/appointments/${a.id}/check-in`, { method: "POST", body: {} });
      setTicket(r.ticket);
      reloadAll();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }
  async function cancel(a: Appointment) {
    if (!window.confirm(`Hủy lịch hẹn của ${a.patient.fullName}?`)) return;
    try {
      await api(`/api/appointments/${a.id}`, { method: "PATCH", body: { status: "CANCELLED" } });
      toast.success("Đã hủy lịch hẹn");
      reloadAll();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  return (
    <div className="space-y-4">
      <Card
        title="Khung giờ khám"
        actions={canManage && <Button onClick={() => setBooking({ patient: null })}><CalendarPlus className="size-4" /> Đặt lịch mới</Button>}
      >
        <div className="mb-4 flex flex-wrap gap-3">
          <Input type="date" className="w-48" value={date} onChange={(e) => setDate(e.target.value || today)} />
          <Select className="w-64" value={clinicId} onChange={(e) => setClinicSel(e.target.value)}>
            {clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </div>
        <SlotGrid
          slots={slots.data}
          onPick={canManage ? (s) => setBooking({ patient: null, slot: s.scheduledAt }) : undefined}
        />
      </Card>

      <Card title={`Lịch hẹn ngày ${date.split("-").reverse().join("/")}`} bodyClassName="p-0">
        {appts.loading && !appts.data ? <Loading /> : !appts.data?.length ? <Empty>Chưa có lịch hẹn</Empty> : (
          <Table>
            <THead><tr><Th>Giờ</Th><Th>Bệnh nhân</Th><Th>Lý do</Th><Th>Trạng thái</Th><Th>Số TT</Th>{canManage && <Th className="text-right">Thao tác</Th>}</tr></THead>
            <TBody>
              {appts.data.map((a) => (
                <Tr key={a.id}>
                  <Td className="font-semibold tabular-nums">{formatTime(a.scheduledAt).slice(0, 5)}</Td>
                  <Td><span className="font-medium text-slate-900">{a.patient.fullName}</span> <span className="font-mono text-sm text-brand-700">{a.patient.code}</span></Td>
                  <Td>{a.reason ?? "—"}</Td>
                  <Td><Badge tone={STATUS[a.status].tone}>{STATUS[a.status].label}</Badge></Td>
                  <Td className="font-bold tabular-nums">{a.ticket?.number ?? "—"}</Td>
                  {canManage && (
                    <Td className="text-right">
                      {a.status === "BOOKED" && (
                        <div className="flex justify-end gap-1">
                          {date === today && <Button size="sm" variant="success" onClick={() => checkIn(a)}><Check className="size-4" /> Check-in</Button>}
                          <Button size="sm" variant="ghost" onClick={() => cancel(a)}><X className="size-4" /> Hủy</Button>
                        </div>
                      )}
                    </Td>
                  )}
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
      </Card>

      {booking && (
        <BookingModal
          initialPatient={booking.patient}
          initialClinicId={clinicId}
          initialDate={date}
          initialSlot={booking.slot}
          onClose={closeBooking}
          onBooked={() => { closeBooking(); reloadAll(); }}
        />
      )}
      <TicketModal ticket={ticket} onClose={() => setTicket(null)} />
    </div>
  );
}
