"use client";

import { useState } from "react";
import { Alert, Button, Card, Loading, PageHeader } from "@/components/ui";
import { useToast } from "@/components/toast";
import { api, errMsg, useApi } from "@/lib/client";
import { FUNCTIONS, FUNCTION_LABELS } from "@/lib/rbac";

type RoleRow = { id: number; code: string; name: string; userCount: number; permissions: string[] };
type Cell = "Q" | "X" | "-";

function cellOf(perms: string[], fn: string): Cell {
  if (perms.includes(`${fn}:manage`)) return "Q";
  if (perms.includes(`${fn}:view`)) return "X";
  return "-";
}
const NEXT: Record<Cell, Cell> = { "-": "X", X: "Q", Q: "-" };
const CELL_CLS: Record<Cell, string> = {
  Q: "bg-brand-600 text-white border-brand-600",
  X: "bg-brand-50 text-brand-700 border-brand-200",
  "-": "bg-white text-slate-300 border-slate-200",
};

// UC04 Gán quyền — ma trận Bảng 35, bấm vào ô để đổi: – → X → Q
export default function RolesPage() {
  const toast = useToast();
  const roles = useApi<RoleRow[]>("/api/admin/roles");
  // Chỉ lưu các vai trò đã chỉnh; vai trò chưa chỉnh lấy theo dữ liệu server
  const [edits, setEdits] = useState<Record<number, string[]>>({});
  const [saving, setSaving] = useState(false);
  const permsOf = (r: RoleRow) => edits[r.id] ?? r.permissions;

  const dirty = roles.data?.filter((r) => edits[r.id] && JSON.stringify([...r.permissions].sort()) !== JSON.stringify([...edits[r.id]].sort())) ?? [];

  function toggle(role: RoleRow, fn: string) {
    setEdits((d) => {
      const current = d[role.id] ?? role.permissions;
      const perms = current.filter((p) => !p.startsWith(`${fn}:`));
      const next = NEXT[cellOf(current, fn)];
      if (next === "Q") perms.push(`${fn}:manage`, `${fn}:view`);
      if (next === "X") perms.push(`${fn}:view`);
      return { ...d, [role.id]: perms };
    });
  }

  async function save() {
    setSaving(true);
    try {
      for (const r of dirty) await api(`/api/admin/roles/${r.id}`, { method: "PUT", body: { permissions: edits[r.id] } });
      toast.success("Đã lưu phân quyền");
      await roles.reload();
      setEdits({});
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Ma trận phân quyền"
        subtitle="Q: toàn quyền · X: chỉ xem · –: không truy cập. Bấm vào ô để thay đổi."
        actions={<>
          {dirty.length > 0 && <Button variant="secondary" onClick={() => setEdits({})}>Hoàn tác</Button>}
          <Button onClick={save} loading={saving} disabled={!dirty.length}>Lưu thay đổi{dirty.length ? ` (${dirty.length})` : ""}</Button>
        </>}
      />
      <Alert tone="yellow" className="mb-4">Thay đổi có hiệu lực ngay với mọi người dùng thuộc vai trò, ở cả giao diện và API.</Alert>
      <Card bodyClassName="p-0">
        {!roles.data ? <Loading /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-[15px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="px-4 py-3 text-left font-medium text-slate-600">Chức năng</th>
                  {roles.data.map((r) => (
                    <th key={r.id} className="px-2 py-3 text-center font-medium text-slate-700">
                      <div>{r.name}</div>
                      <div className="text-xs font-normal text-slate-400">{r.userCount} người dùng</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {FUNCTIONS.map((fn) => (
                  <tr key={fn}>
                    <td className="px-4 py-2.5 font-medium text-slate-800">{FUNCTION_LABELS[fn]}</td>
                    {roles.data!.map((r) => {
                      const c = cellOf(permsOf(r), fn);
                      return (
                        <td key={r.id} className="px-2 py-2 text-center">
                          <button
                            onClick={() => toggle(r, fn)}
                            className={`size-9 rounded-lg border font-semibold transition-colors ${CELL_CLS[c]}`}
                            aria-label={`${r.name} – ${FUNCTION_LABELS[fn]}: ${c}`}
                          >
                            {c === "-" ? "–" : c}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
