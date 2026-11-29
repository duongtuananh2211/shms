"use client";

import { useState } from "react";
import { Button, Card, Field, Input, PageHeader } from "@/components/ui";
import { useToast } from "@/components/toast";
import { api, errMsg } from "@/lib/client";

// UC02 Đổi mật khẩu
export default function ChangePasswordPage() {
  const toast = useToast();
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [loading, setLoading] = useState(false);
  const mismatch = form.confirm.length > 0 && form.confirm !== form.newPassword;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (mismatch) return;
    setLoading(true);
    try {
      await api("/api/auth/password", { body: { currentPassword: form.currentPassword, newPassword: form.newPassword } });
      toast.success("Đã đổi mật khẩu");
      setForm({ currentPassword: "", newPassword: "", confirm: "" });
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-lg">
      <PageHeader title="Đổi mật khẩu" />
      <Card>
        <form onSubmit={submit} className="space-y-4">
          <Field label="Mật khẩu hiện tại" required>
            <Input type="password" autoComplete="current-password" value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} />
          </Field>
          <Field label="Mật khẩu mới" required hint="Tối thiểu 8 ký tự">
            <Input type="password" autoComplete="new-password" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} />
          </Field>
          <Field label="Nhập lại mật khẩu mới" required error={mismatch ? "Mật khẩu nhập lại không khớp" : null}>
            <Input type="password" autoComplete="new-password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} />
          </Field>
          <Button type="submit" loading={loading} disabled={!form.currentPassword || form.newPassword.length < 8 || mismatch}>
            Lưu mật khẩu mới
          </Button>
        </form>
      </Card>
    </div>
  );
}
