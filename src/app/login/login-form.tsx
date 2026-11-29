"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { HeartPulse } from "lucide-react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { api, errMsg } from "@/lib/client";

const DEMO = [
  ["admin", "Quản trị"],
  ["tiepdon", "Tiếp đón"],
  ["bacsi", "Bác sĩ"],
  ["dieuduong", "Điều dưỡng"],
  ["ktv", "KTV CLS"],
  ["duocsi", "Dược sĩ"],
  ["thungan", "Thu ngân"],
  ["giamdoc", "Ban giám đốc"],
];

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api("/api/auth/login", { body: { username, password } });
      const next = params.get("next");
      router.replace(next && next.startsWith("/") ? next : "/");
      router.refresh();
    } catch (err) {
      setError(errMsg(err));
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-md">
      <div className="mb-6 flex items-center justify-center gap-3">
        <div className="flex size-12 items-center justify-center rounded-xl bg-brand-600 text-white shadow">
          <HeartPulse className="size-7" />
        </div>
        <div>
          <div className="text-xl font-semibold text-slate-900">SHMS</div>
          <div className="text-sm text-slate-500">Hệ thống quản lý bệnh viện thông minh</div>
        </div>
      </div>
      <form onSubmit={submit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-lg font-semibold text-slate-900">Đăng nhập</h1>
        {error && <Alert tone="red">{error}</Alert>}
        <Field label="Tên đăng nhập" required>
          <Input autoFocus autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} />
        </Field>
        <Field label="Mật khẩu" required>
          <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={loading} disabled={!username || !password}>
          Đăng nhập
        </Button>
      </form>
      <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-white/60 p-4 text-sm text-slate-600">
        <div className="mb-2 font-medium text-slate-700">Tài khoản demo (Bảng 40) — bấm để điền:</div>
        <div className="flex flex-wrap gap-1.5">
          {DEMO.map(([u, label]) => (
            <button
              key={u}
              type="button"
              onClick={() => setUsername(u)}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 hover:border-brand-300 hover:bg-brand-50"
            >
              <span className="font-mono text-brand-700">{u}</span> <span className="text-slate-500">· {label}</span>
            </button>
          ))}
        </div>
        <div className="mt-2 text-xs text-slate-500">Mật khẩu demo ghi trong tài liệu hướng dẫn cài đặt (README). Không dùng cho môi trường thật.</div>
      </div>
    </div>
  );
}
