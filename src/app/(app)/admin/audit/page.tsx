"use client";

import { useState } from "react";
import { Badge, Button, Card, Empty, Input, Loading, PageHeader, Select, Table, TBody, Td, Th, THead, Tr, type Tone } from "@/components/ui";
import { useApi } from "@/lib/client";
import { formatDateTime } from "@/lib/format";

type Log = {
  id: number; username: string | null; action: string; entity: string | null; entityId: string | null; detail: unknown; ip: string | null; createdAt: string;
  user: { fullName: string; role: { name: string } } | null;
};
type Resp = { total: number; page: number; pageSize: number; items: Log[]; actions: string[] };

const ACTION_TONE = (a: string): Tone =>
  a === "ACCESS_DENIED" || a === "ACCOUNT_LOCKED" || a === "LOGIN_LOCKED" ? "red" : a === "LOGIN_FAILED" ? "yellow" : a.startsWith("VIEW") ? "purple" : a === "LOGIN" ? "green" : "blue";

export default function AuditPage() {
  const [f, setF] = useState({ action: "", username: "", from: "", to: "" });
  const [page, setPage] = useState(1);
  const qs = new URLSearchParams({ ...f, page: String(page) }).toString();
  const logs = useApi<Resp>(`/api/admin/audit-logs?${qs}`);
  const pages = logs.data ? Math.max(1, Math.ceil(logs.data.total / logs.data.pageSize)) : 1;
  const set = (k: keyof typeof f, v: string) => { setF({ ...f, [k]: v }); setPage(1); };

  return (
    <div>
      <PageHeader title="Nhật ký hệ thống" subtitle="Đăng nhập, truy cập hồ sơ bệnh nhân, từ chối quyền, thay đổi dữ liệu" />
      <Card bodyClassName="p-0">
        <div className="flex flex-wrap gap-2 border-b border-slate-100 p-3">
          <Select className="w-56" value={f.action} onChange={(e) => set("action", e.target.value)}>
            <option value="">Tất cả hành động</option>
            {logs.data?.actions.map((a) => <option key={a} value={a}>{a}</option>)}
          </Select>
          <Input className="w-48" placeholder="Tên đăng nhập" value={f.username} onChange={(e) => set("username", e.target.value)} />
          <Input className="w-44" type="date" value={f.from} onChange={(e) => set("from", e.target.value)} />
          <Input className="w-44" type="date" value={f.to} onChange={(e) => set("to", e.target.value)} />
          <Button variant="secondary" onClick={() => void logs.reload()}>Làm mới</Button>
        </div>
        {logs.loading && !logs.data ? <Loading /> : !logs.data?.items.length ? <Empty /> : (
          <Table>
            <THead><tr><Th>Thời điểm</Th><Th>Người dùng</Th><Th>Hành động</Th><Th>Đối tượng</Th><Th>Chi tiết</Th><Th>IP</Th></tr></THead>
            <TBody>
              {logs.data.items.map((l) => (
                <Tr key={l.id}>
                  <Td className="whitespace-nowrap tabular-nums">{formatDateTime(l.createdAt)}</Td>
                  <Td>
                    <div className="font-medium text-slate-900">{l.user?.fullName ?? l.username ?? "—"}</div>
                    <div className="text-xs text-slate-500">{l.username}{l.user ? ` · ${l.user.role.name}` : ""}</div>
                  </Td>
                  <Td><Badge tone={ACTION_TONE(l.action)}>{l.action}</Badge></Td>
                  <Td className="text-sm">{l.entity ? `${l.entity}${l.entityId ? ` #${l.entityId}` : ""}` : "—"}</Td>
                  <Td className="max-w-md truncate font-mono text-xs text-slate-500" >{l.detail ? JSON.stringify(l.detail) : ""}</Td>
                  <Td className="text-xs text-slate-500">{l.ip ?? ""}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
        <div className="flex items-center justify-between border-t border-slate-100 p-3 text-sm text-slate-500">
          <span>Tổng {logs.data?.total ?? 0} dòng</span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Trước</Button>
            <span>Trang {page}/{pages}</span>
            <Button size="sm" variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>Sau</Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
