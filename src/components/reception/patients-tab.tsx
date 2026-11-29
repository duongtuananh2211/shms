"use client";

import { useEffect, useState } from "react";
import { CalendarPlus, Pencil, Plus, Search, Ticket as TicketIcon } from "lucide-react";
import { Badge, Button, Card, Empty, Field, Input, Loading, Modal, Select, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { useToast } from "@/components/toast";
import { useCan, useSession } from "@/components/session";
import { api, errMsg, useApi } from "@/lib/client";
import { ageOf, formatDate, GENDER_LABELS } from "@/lib/format";
import { PatientFormModal } from "./patient-form";
import { TicketModal, useClinics, type Patient, type Ticket } from "./shared";

const PAGE_SIZE = 15;

export function PatientsTab({ onBook }: { onBook: (p: Patient) => void }) {
  const toast = useToast();
  const me = useSession();
  const canManage = useCan()("reception", "manage");
  const clinics = useClinics();
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(text.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [text]);

  const list = useApi<{ items: Patient[]; total: number }>(`/api/patients?q=${encodeURIComponent(q)}&page=${page}&pageSize=${PAGE_SIZE}`);
  const [form, setForm] = useState<{ patient: Patient | null } | null>(null);
  const [issue, setIssue] = useState<Patient | null>(null);
  const [clinicId, setClinicId] = useState("");
  const [issuing, setIssuing] = useState(false);
  const [ticket, setTicket] = useState<Ticket | null>(null);

  const total = list.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  async function openExisting(id: number) {
    try {
      const p = await api<Patient>(`/api/patients/${id}`);
      setForm({ patient: p });
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  async function issueTicket() {
    if (!issue || !clinicId) return;
    setIssuing(true);
    try {
      const t = await api<Ticket>("/api/queue", { body: { patientId: issue.id, clinicId: Number(clinicId) } });
      setIssue(null);
      setTicket(t);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setIssuing(false);
    }
  }

  return (
    <>
      <Card
        bodyClassName="p-0"
        title="Danh sách bệnh nhân"
        actions={canManage && <Button onClick={() => setForm({ patient: null })}><Plus className="size-4" /> Đăng ký bệnh nhân mới</Button>}
      >
        <div className="border-b border-slate-100 p-3">
          <div className="relative max-w-md">
            <Search className="absolute top-2.5 left-3 size-5 text-slate-400" />
            <Input className="pl-10" placeholder="Tìm theo mã BN, họ tên, CCCD, SĐT, số thẻ BHYT" value={text} onChange={(e) => setText(e.target.value)} />
          </div>
        </div>
        {list.loading && !list.data ? <Loading /> : !list.data?.items.length ? <Empty>Không tìm thấy bệnh nhân</Empty> : (
          <Table>
            <THead><tr><Th>Mã BN</Th><Th>Họ tên</Th><Th>Ngày sinh</Th><Th>Giới</Th><Th>CCCD</Th><Th>SĐT</Th><Th>BHYT</Th>{canManage && <Th className="text-right">Thao tác</Th>}</tr></THead>
            <TBody>
              {list.data.items.map((p) => (
                <Tr key={p.id}>
                  <Td className="font-mono text-brand-700">{p.code}</Td>
                  <Td className="font-medium text-slate-900">{p.fullName}</Td>
                  <Td>{formatDate(p.dateOfBirth)} <span className="text-slate-400">({ageOf(p.dateOfBirth)})</span></Td>
                  <Td>{GENDER_LABELS[p.gender]}</Td>
                  <Td className="font-mono text-sm">{p.nationalId ?? "—"}</Td>
                  <Td>{p.phone ?? "—"}</Td>
                  <Td>{p.insuranceRate ? <Badge tone="green">BHYT {p.insuranceRate}%</Badge> : <span className="text-slate-400">Không</span>}</Td>
                  {canManage && (
                    <Td className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" onClick={() => { setIssue(p); setClinicId(me.clinicId ? String(me.clinicId) : ""); }}><TicketIcon className="size-4" /> Cấp số</Button>
                        <Button size="sm" variant="secondary" onClick={() => onBook(p)}><CalendarPlus className="size-4" /> Đặt lịch</Button>
                        <Button size="sm" variant="ghost" title="Sửa hồ sơ" onClick={() => setForm({ patient: p })}><Pencil className="size-4" /></Button>
                      </div>
                    </Td>
                  )}
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm text-slate-600">
          <span>{total} bệnh nhân</span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Trước</Button>
            <span>Trang {page} / {pages}</span>
            <Button size="sm" variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>Sau</Button>
          </div>
        </div>
      </Card>

      <PatientFormModal
        open={!!form}
        patient={form?.patient ?? null}
        onClose={() => setForm(null)}
        onSaved={() => { setForm(null); void list.reload(); }}
        onOpenExisting={(id) => void openExisting(id)}
      />

      <Modal
        open={!!issue}
        onClose={() => setIssue(null)}
        size="sm"
        title="Cấp số thứ tự"
        footer={<><Button variant="secondary" onClick={() => setIssue(null)}>Hủy</Button><Button loading={issuing} disabled={!clinicId} onClick={issueTicket}>Cấp số</Button></>}
      >
        {issue && (
          <div className="space-y-3">
            <div className="text-slate-700">Bệnh nhân: <b>{issue.fullName}</b> <span className="font-mono text-sm text-brand-700">{issue.code}</span></div>
            <Field label="Phòng khám" required>
              <Select value={clinicId} onChange={(e) => setClinicId(e.target.value)}>
                <option value="">— Chọn phòng khám —</option>
                {clinics.map((c) => <option key={c.id} value={c.id}>{c.name}{c.room ? ` (${c.room})` : ""}</option>)}
              </Select>
            </Field>
          </div>
        )}
      </Modal>
      <TicketModal ticket={ticket} onClose={() => setTicket(null)} />
    </>
  );
}
