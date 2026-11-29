"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Save, Stethoscope } from "lucide-react";
import { Alert, Badge, Button, Card, Field, Input, Loading, Modal, PageHeader, Textarea } from "@/components/ui";
import { useToast } from "@/components/toast";
import { useCan, useSession } from "@/components/session";
import { api, errMsg, useApi } from "@/lib/client";
import { ageOf, formatDateTime, GENDER_LABELS } from "@/lib/format";
import { IcdPicker, type IcdItem } from "@/components/encounters/icd-picker";
import { PrescriptionSection, rxFromPrescription, type RxDraft } from "@/components/encounters/prescription-section";
import type { Encounter } from "@/components/encounters/types";

// UC09 Lập phiếu khám, UC10 Chẩn đoán ICD-10, UC11 Kê đơn thuốc
export default function EncounterPage() {
  const { id } = useParams<{ id: string }>();
  const enc = useApi<Encounter>(`/api/encounters/${id}`);

  return (
    <div>
      <Link href="/encounters" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" /> Danh sách khám
      </Link>
      {enc.error ? (
        <Alert tone="red">{enc.error.message}</Alert>
      ) : !enc.data ? (
        <Loading />
      ) : (
        <EncounterView key={enc.data.id} enc={enc.data} onChange={enc.setData} />
      )}
    </div>
  );
}

type Form = {
  pulse: string; temperature: string; bloodPressure: string;
  symptoms: string; examination: string; diagnosis: IcdItem | null; diagnosisNote: string; conclusion: string;
};

function formOf(e: Encounter): Form {
  return {
    pulse: e.pulse != null ? String(e.pulse) : "",
    temperature: e.temperature != null ? String(e.temperature) : "",
    bloodPressure: e.bloodPressure ?? "",
    symptoms: e.symptoms ?? "",
    examination: e.examination ?? "",
    diagnosis: e.diagnosis,
    diagnosisNote: e.diagnosisNote ?? "",
    conclusion: e.conclusion ?? "",
  };
}

function EncounterView({ enc, onChange }: { enc: Encounter; onChange: (e: Encounter) => void }) {
  const toast = useToast();
  const me = useSession();
  const can = useCan();
  const [form, setForm] = useState<Form>(() => formOf(enc));
  const [rx, setRx] = useState<RxDraft>(() => rxFromPrescription(enc.prescription));
  const [saving, setSaving] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [diagError, setDiagError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mine = enc.doctorId === me.id;
  const canManage = can("encounters", "manage") && mine;
  const readOnly = !canManage || enc.status !== "IN_PROGRESS";
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const p = enc.patient;

  function draftBody() {
    return {
      pulse: form.pulse.trim() ? Number(form.pulse) : null,
      temperature: form.temperature.trim() ? Number(form.temperature.replace(",", ".")) : null,
      bloodPressure: form.bloodPressure.trim() || null,
      symptoms: form.symptoms.trim() || null,
      examination: form.examination.trim() || null,
      diagnosisCode: form.diagnosis?.code ?? null,
      diagnosisNote: form.diagnosisNote.trim() || null,
      conclusion: form.conclusion.trim() || null,
    };
  }

  async function saveDraft(quiet = false) {
    setError(null);
    const saved = await api<Partial<Encounter>>(`/api/encounters/${enc.id}`, { method: "PATCH", body: draftBody() });
    onChange({ ...enc, ...saved, patient: enc.patient, clinic: enc.clinic, doctor: enc.doctor, ticket: enc.ticket });
    if (!quiet) toast.success("Đã lưu phiếu khám");
  }

  async function onSave() {
    setSaving(true);
    try {
      await saveDraft();
      setDiagError(null);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setSaving(false);
    }
  }

  async function onComplete() {
    setCompleting(true);
    setDiagError(null);
    setError(null);
    try {
      await saveDraft(true);
      const done = await api<Partial<Encounter>>(`/api/encounters/${enc.id}/complete`, { body: {} });
      onChange({ ...enc, ...done, patient: enc.patient, clinic: enc.clinic, doctor: enc.doctor, ticket: enc.ticket });
      toast.success("Đã kết thúc khám");
      setConfirmOpen(false);
    } catch (e) {
      setConfirmOpen(false);
      const msg = errMsg(e);
      if (msg.includes("chẩn đoán")) setDiagError(msg);
      else setError(msg);
    } finally {
      setCompleting(false);
    }
  }

  const rxDirty = canManage && JSON.stringify(rx) !== JSON.stringify(rxFromPrescription(enc.prescription));

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Phiếu khám ${enc.code}`}
        subtitle={`${enc.clinic.name} · BS. ${enc.doctor.fullName.replace(/^BS\.\s*/, "")} · bắt đầu ${formatDateTime(enc.startedAt)}${enc.ticket ? ` · số ${enc.ticket.number}` : ""}`}
        actions={
          <Badge tone={enc.status === "COMPLETED" ? "green" : enc.status === "CANCELLED" ? "gray" : "blue"}>
            {enc.status === "COMPLETED" ? "Đã kết thúc" : enc.status === "CANCELLED" ? "Đã hủy" : "Đang khám"}
          </Badge>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
          <div>
            <div className="text-xl font-semibold text-slate-900">{p.fullName}</div>
            <div className="text-sm text-slate-500">{p.code}</div>
          </div>
          <Meta label="Tuổi">{ageOf(p.dateOfBirth)}</Meta>
          <Meta label="Giới tính">{GENDER_LABELS[p.gender]}</Meta>
          <Meta label="BHYT">{p.insuranceRate != null ? <Badge tone="green">Hưởng {p.insuranceRate}%</Badge> : <Badge>Không có BHYT</Badge>}</Meta>
          {p.insuranceNumber && <Meta label="Số thẻ BHYT">{p.insuranceNumber}</Meta>}
        </div>
      </Card>

      {!canManage && enc.status === "IN_PROGRESS" && <Alert tone="blue">Bạn đang xem phiếu khám ở chế độ chỉ xem.</Alert>}
      {enc.status === "COMPLETED" && <Alert tone="green">Phiếu khám đã kết thúc{enc.completedAt ? ` lúc ${formatDateTime(enc.completedAt)}` : ""}. Nội dung chỉ để xem.</Alert>}
      {error && <Alert tone="red">{error}</Alert>}

      <Card title={<span className="flex items-center gap-2"><Stethoscope className="size-5 text-brand-600" /> Khám bệnh</span>}>
        <div className="space-y-4">
          <div>
            <div className="mb-2 text-sm font-semibold text-slate-600">Sinh hiệu cơ bản</div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Mạch (lần/phút)"><Input type="number" min={0} value={form.pulse} onChange={(e) => set("pulse", e.target.value)} disabled={readOnly} /></Field>
              <Field label="Nhiệt độ (°C)"><Input type="number" step="0.1" min={25} max={45} value={form.temperature} onChange={(e) => set("temperature", e.target.value)} disabled={readOnly} /></Field>
              <Field label="Huyết áp (mmHg)"><Input placeholder="120/80" value={form.bloodPressure} onChange={(e) => set("bloodPressure", e.target.value)} disabled={readOnly} /></Field>
            </div>
          </div>
          <Field label="Triệu chứng"><Textarea rows={3} value={form.symptoms} onChange={(e) => set("symptoms", e.target.value)} disabled={readOnly} /></Field>
          <Field label="Khám lâm sàng"><Textarea rows={3} value={form.examination} onChange={(e) => set("examination", e.target.value)} disabled={readOnly} /></Field>

          <div className={diagError ? "rounded-lg border border-red-300 bg-red-50/40 p-3" : ""}>
            <div className="mb-1 text-sm font-medium text-slate-700">Chẩn đoán (ICD-10) <span className="text-red-600">*</span></div>
            <IcdPicker value={form.diagnosis} onChange={(v) => { set("diagnosis", v); setDiagError(null); }} disabled={readOnly} />
            {diagError && <Alert tone="red" className="mt-2">{diagError}</Alert>}
            <Field label="Ghi chú chẩn đoán" className="mt-3">
              <Input value={form.diagnosisNote} onChange={(e) => set("diagnosisNote", e.target.value)} disabled={readOnly} placeholder="Chẩn đoán kèm theo, mức độ..." />
            </Field>
          </div>

          <Field label="Kết luận, hướng xử trí"><Textarea rows={3} value={form.conclusion} onChange={(e) => set("conclusion", e.target.value)} disabled={readOnly} /></Field>
        </div>
        {!readOnly && (
          <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={onSave} loading={saving} disabled={completing}><Save className="size-4" /> Lưu</Button>
            <Button variant="success" onClick={() => setConfirmOpen(true)} disabled={saving}><CheckCircle2 className="size-4" /> Kết thúc khám</Button>
          </div>
        )}
      </Card>

      <PrescriptionSection
        encounterId={enc.id}
        prescription={enc.prescription}
        canEdit={!readOnly}
        draft={rx}
        onDraft={setRx}
        onSaved={(prescription) => {
          onChange({ ...enc, prescription });
          setRx(rxFromPrescription(prescription));
        }}
      />

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Kết thúc khám"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)}>Quay lại</Button>
            <Button variant="success" onClick={onComplete} loading={completing}>Kết thúc khám</Button>
          </>
        }
      >
        <div className="space-y-2 text-slate-700">
          <p>Lưu phiếu khám và kết thúc lượt khám của {p.fullName}? Sau khi kết thúc sẽ không thể chỉnh sửa.</p>
          {rxDirty && <Alert tone="yellow">Đơn thuốc có thay đổi chưa lưu. Hãy bấm «Lưu đơn» trước nếu muốn giữ lại.</Alert>}
        </div>
      </Modal>
    </div>
  );
}

function Meta({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-slate-500">{label}</div>
      <div className="font-medium text-slate-900">{children}</div>
    </div>
  );
}
