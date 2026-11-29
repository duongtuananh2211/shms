"use client";

import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Alert, Button, Field, Input, Modal, Select } from "@/components/ui";
import { useToast } from "@/components/toast";
import { api, ApiError, errMsg } from "@/lib/client";
import { formatDate } from "@/lib/format";
import type { Patient } from "./shared";

type Existing = { id: number; code: string; fullName: string; dateOfBirth: string; phone: string | null };
type Form = {
  fullName: string; dateOfBirth: string; gender: string; nationalId: string; phone: string; address: string;
  insuranceNumber: string; insuranceRate: string; insuranceExpiry: string;
};

const d10 = (s: string | null | undefined) => (s ? s.slice(0, 10) : "");

function PatientFormInner({ patient, onClose, onSaved, onOpenExisting }: {
  patient: Patient | null;
  onClose: () => void;
  onSaved: (p: Patient) => void;
  onOpenExisting: (id: number) => void;
}) {
  const toast = useToast();
  const [f, setF] = useState<Form>({
    fullName: patient?.fullName ?? "",
    dateOfBirth: d10(patient?.dateOfBirth),
    gender: patient?.gender ?? "",
    nationalId: patient?.nationalId ?? "",
    phone: patient?.phone ?? "",
    address: patient?.address ?? "",
    insuranceNumber: patient?.insuranceNumber ?? "",
    insuranceRate: patient?.insuranceRate ? String(patient.insuranceRate) : "",
    insuranceExpiry: d10(patient?.insuranceExpiry),
  });
  const [saving, setSaving] = useState(false);
  const [dup, setDup] = useState<Existing | null>(null);
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const set = (k: keyof Form, v: string) => {
    setF((s) => ({ ...s, [k]: v }));
    if (k === "nationalId") setDup(null);
  };

  async function save() {
    setSaving(true);
    setErrors({});
    const body = { ...f, insuranceRate: f.insuranceRate ? Number(f.insuranceRate) : undefined };
    try {
      const saved = patient
        ? await api<Patient>(`/api/patients/${patient.id}`, { method: "PATCH", body })
        : await api<Patient>("/api/patients", { body });
      toast.success(patient ? "Đã cập nhật hồ sơ" : `Đã đăng ký bệnh nhân ${saved.code}`);
      onSaved(saved);
    } catch (e) {
      const existing = e instanceof ApiError && e.status === 409 ? (e.details as { existing?: Existing } | undefined)?.existing : undefined;
      if (existing) setDup(existing);
      else if (e instanceof ApiError && e.status === 400 && e.details && typeof e.details === "object") setErrors(e.details as Record<string, string[]>);
      else toast.error(errMsg(e));
    } finally {
      setSaving(false);
    }
  }

  const err = (k: string) => errors[k]?.[0] ?? null;
  const hasIns = !!f.insuranceNumber.trim();

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={patient ? `Sửa hồ sơ ${patient.code}` : "Đăng ký bệnh nhân mới"}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Hủy</Button>
        <Button loading={saving} onClick={save} disabled={!f.fullName.trim() || !f.dateOfBirth || !f.gender || (hasIns && !f.insuranceRate)}>Lưu</Button>
      </>}
    >
      {dup && (
        <Alert tone="yellow" className="mb-4">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-5 shrink-0" />
            <div className="flex-1">
              <div className="font-semibold">Số CCCD đã tồn tại trong hệ thống</div>
              <div className="mt-1">Gợi ý hồ sơ cũ: <b>{dup.fullName}</b> <span className="font-mono">{dup.code}</span> · sinh {formatDate(dup.dateOfBirth)}{dup.phone ? ` · ${dup.phone}` : ""}</div>
              <Button size="sm" className="mt-2" onClick={() => onOpenExisting(dup.id)}>Mở hồ sơ cũ</Button>
            </div>
          </div>
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Họ và tên" required error={err("fullName")} className="sm:col-span-2">
          <Input value={f.fullName} onChange={(e) => set("fullName", e.target.value)} autoFocus />
        </Field>
        <Field label="Ngày sinh" required error={err("dateOfBirth")}>
          <Input type="date" max={new Date().toISOString().slice(0, 10)} value={f.dateOfBirth} onChange={(e) => set("dateOfBirth", e.target.value)} />
        </Field>
        <Field label="Giới tính" required error={err("gender")}>
          <Select value={f.gender} onChange={(e) => set("gender", e.target.value)}>
            <option value="">— Chọn —</option>
            <option value="MALE">Nam</option>
            <option value="FEMALE">Nữ</option>
            <option value="OTHER">Khác</option>
          </Select>
        </Field>
        <Field label="Số CCCD" error={err("nationalId")} hint="12 chữ số">
          <Input inputMode="numeric" maxLength={12} value={f.nationalId} onChange={(e) => set("nationalId", e.target.value.replace(/\D/g, ""))} />
        </Field>
        <Field label="Số điện thoại" error={err("phone")}>
          <Input inputMode="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} />
        </Field>
        <Field label="Địa chỉ" className="sm:col-span-2" error={err("address")}>
          <Input value={f.address} onChange={(e) => set("address", e.target.value)} />
        </Field>
        <Field label="Số thẻ BHYT" error={err("insuranceNumber")}>
          <Input value={f.insuranceNumber} onChange={(e) => set("insuranceNumber", e.target.value.toUpperCase())} />
        </Field>
        <Field label="Mức hưởng BHYT" required={hasIns} error={err("insuranceRate")}>
          <Select value={f.insuranceRate} onChange={(e) => set("insuranceRate", e.target.value)} disabled={!hasIns}>
            <option value="">—</option>
            <option value="80">80%</option>
            <option value="95">95%</option>
            <option value="100">100%</option>
          </Select>
        </Field>
        <Field label="Hạn thẻ BHYT" error={err("insuranceExpiry")}>
          <Input type="date" value={f.insuranceExpiry} disabled={!hasIns} onChange={(e) => set("insuranceExpiry", e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

/** Modal đăng ký / sửa bệnh nhân. `patient` = null → đăng ký mới. */
export function PatientFormModal(props: {
  open: boolean;
  patient: Patient | null;
  onClose: () => void;
  onSaved: (p: Patient) => void;
  onOpenExisting: (id: number) => void;
}) {
  if (!props.open) return null;
  return <PatientFormInner key={props.patient?.id ?? "new"} {...props} />;
}
