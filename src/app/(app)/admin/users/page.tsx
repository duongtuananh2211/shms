"use client";

import { useState } from "react";
import { Lock, Plus, Search, Unlock } from "lucide-react";
import { Badge, Button, Card, Empty, Field, Input, Loading, Modal, PageHeader, Select, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { useToast } from "@/components/toast";
import { useSession } from "@/components/session";
import { api, errMsg, useApi } from "@/lib/client";
import { formatDateTime } from "@/lib/format";

type UserRow = {
  id: number; username: string; fullName: string; isActive: boolean; lockedUntil: string | null; lastLoginAt: string | null;
  role: { id: number; code: string; name: string }; clinic: { id: number; name: string } | null; ward: { id: number; name: string } | null;
};
type Lookups = { clinics: { id: number; name: string }[]; wards: { id: number; name: string }[]; roles: { id: number; code: string; name: string }[] };

type FormState = { id?: number; username: string; fullName: string; password: string; roleId: string; clinicId: string; wardId: string };
const EMPTY: FormState = { username: "", fullName: "", password: "", roleId: "", clinicId: "", wardId: "" };

// UC03 Quản lý tài khoản, UC04 Gán vai trò
export default function UsersPage() {
  const me = useSession();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [roleId, setRoleId] = useState("");
  const users = useApi<UserRow[]>(`/api/admin/users?q=${encodeURIComponent(q)}&roleId=${roleId}`);
  const lookups = useApi<Lookups>("/api/lookups");
  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);

  const isNew = form && !form.id;

  async function save() {
    if (!form) return;
    setSaving(true);
    try {
      const common = {
        fullName: form.fullName,
        roleId: Number(form.roleId),
        clinicId: form.clinicId ? Number(form.clinicId) : null,
        wardId: form.wardId ? Number(form.wardId) : null,
      };
      if (isNew) {
        await api("/api/admin/users", { body: { ...common, username: form.username, password: form.password } });
        toast.success(`Đã tạo tài khoản ${form.username}`);
      } else {
        await api(`/api/admin/users/${form.id}`, { method: "PATCH", body: { ...common, ...(form.password ? { newPassword: form.password } : {}) } });
        toast.success("Đã cập nhật tài khoản");
      }
      setForm(null);
      void users.reload();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setSaving(false);
    }
  }

  async function patch(u: UserRow, body: Record<string, unknown>, msg: string) {
    try {
      await api(`/api/admin/users/${u.id}`, { method: "PATCH", body });
      toast.success(msg);
      void users.reload();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  const locked = (u: UserRow) => !!u.lockedUntil && new Date(u.lockedUntil) > new Date();

  return (
    <div>
      <PageHeader
        title="Quản lý tài khoản"
        subtitle="Tạo tài khoản, gán vai trò, khóa / mở khóa, đặt lại mật khẩu"
        actions={<Button onClick={() => setForm({ ...EMPTY })}><Plus className="size-4" /> Thêm tài khoản</Button>}
      />
      <Card bodyClassName="p-0">
        <div className="flex flex-wrap gap-2 border-b border-slate-100 p-3">
          <div className="relative w-72">
            <Search className="absolute top-2.5 left-3 size-5 text-slate-400" />
            <Input className="pl-10" placeholder="Tìm theo tên, tên đăng nhập" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <Select className="w-56" value={roleId} onChange={(e) => setRoleId(e.target.value)}>
            <option value="">Tất cả vai trò</option>
            {lookups.data?.roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </Select>
        </div>
        {users.loading && !users.data ? <Loading /> : !users.data?.length ? <Empty /> : (
          <Table>
            <THead><tr><Th>Tên đăng nhập</Th><Th>Họ tên</Th><Th>Vai trò</Th><Th>Nơi làm việc</Th><Th>Đăng nhập gần nhất</Th><Th>Trạng thái</Th><Th className="text-right">Thao tác</Th></tr></THead>
            <TBody>
              {users.data.map((u) => (
                <Tr key={u.id}>
                  <Td className="font-mono text-brand-700">{u.username}</Td>
                  <Td className="font-medium text-slate-900">{u.fullName}</Td>
                  <Td><Badge tone="blue">{u.role.name}</Badge></Td>
                  <Td>{u.clinic?.name ?? u.ward?.name ?? "—"}</Td>
                  <Td>{formatDateTime(u.lastLoginAt)}</Td>
                  <Td>
                    {!u.isActive ? <Badge tone="gray">Đã khóa</Badge> : locked(u) ? <Badge tone="yellow">Tạm khóa (sai mật khẩu)</Badge> : <Badge tone="green">Hoạt động</Badge>}
                  </Td>
                  <Td className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="secondary" onClick={() => setForm({ id: u.id, username: u.username, fullName: u.fullName, password: "", roleId: String(u.role.id), clinicId: u.clinic ? String(u.clinic.id) : "", wardId: u.ward ? String(u.ward.id) : "" })}>Sửa</Button>
                      {locked(u) && <Button size="sm" variant="secondary" onClick={() => patch(u, { unlock: true }, "Đã mở khóa")}><Unlock className="size-4" /></Button>}
                      {u.id !== me.id && (u.isActive
                        ? <Button size="sm" variant="ghost" title="Khóa tài khoản" onClick={() => patch(u, { isActive: false }, `Đã khóa ${u.username}`)}><Lock className="size-4" /></Button>
                        : <Button size="sm" variant="ghost" title="Kích hoạt" onClick={() => patch(u, { isActive: true }, `Đã kích hoạt ${u.username}`)}><Unlock className="size-4" /></Button>)}
                    </div>
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
      </Card>

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={isNew ? "Thêm tài khoản" : `Sửa tài khoản ${form?.username}`}
        footer={<>
          <Button variant="secondary" onClick={() => setForm(null)}>Hủy</Button>
          <Button loading={saving} onClick={save} disabled={!form?.fullName || !form?.roleId || (!!isNew && (!form.username || form.password.length < 8))}>Lưu</Button>
        </>}
      >
        {form && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tên đăng nhập" required={!!isNew}>
              <Input value={form.username} disabled={!isNew} onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase() })} />
            </Field>
            <Field label="Họ tên" required>
              <Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            </Field>
            <Field label={isNew ? "Mật khẩu" : "Đặt lại mật khẩu"} required={!!isNew} hint={isNew ? "Tối thiểu 8 ký tự" : "Để trống nếu không đổi"}>
              <Input type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </Field>
            <Field label="Vai trò" required>
              <Select value={form.roleId} onChange={(e) => setForm({ ...form, roleId: e.target.value })} disabled={form.id === me.id}>
                <option value="">— Chọn vai trò —</option>
                {lookups.data?.roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </Select>
            </Field>
            <Field label="Phòng khám" hint="Cho bác sĩ, tiếp đón">
              <Select value={form.clinicId} onChange={(e) => setForm({ ...form, clinicId: e.target.value })}>
                <option value="">—</option>
                {lookups.data?.clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            <Field label="Khoa nội trú" hint="Cho điều dưỡng">
              <Select value={form.wardId} onChange={(e) => setForm({ ...form, wardId: e.target.value })}>
                <option value="">—</option>
                {lookups.data?.wards.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </Select>
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}
