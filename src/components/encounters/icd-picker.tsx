"use client";

import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui";
import { api } from "@/lib/client";

export type IcdItem = { code: string; name: string };

// UC10: ô chọn mã ICD-10 tìm theo mã hoặc tên (search-as-you-type)
export function IcdPicker({ value, onChange, disabled }: { value: IcdItem | null; onChange: (v: IcdItem | null) => void; disabled?: boolean }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<IcdItem[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const t = setTimeout(() => {
      api<IcdItem[]>(`/api/icd10?q=${encodeURIComponent(q)}`).then(
        (r) => {
          if (cancelled) return;
          setResults(r);
          setFailed(false);
        },
        () => !cancelled && setFailed(true),
      );
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q, open]);

  if (value) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2">
        <span className="rounded bg-brand-50 px-2 py-0.5 font-mono text-sm font-semibold text-brand-700">{value.code}</span>
        <span className="min-w-0 flex-1 text-slate-900">{value.name}</span>
        {!disabled && (
          <button type="button" onClick={() => onChange(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Bỏ chọn chẩn đoán">
            <X className="size-4" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-3 size-4 text-slate-400" />
      <Input
        className="pl-9"
        placeholder="Gõ mã hoặc tên bệnh, ví dụ J00 hoặc cảm lạnh"
        value={q}
        disabled={disabled}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        autoComplete="off"
      />
      {open && (
        <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
          {failed && <li className="px-3 py-2 text-sm text-red-600">Không tải được danh mục ICD-10</li>}
          {!failed && results.length === 0 && <li className="px-3 py-2 text-sm text-slate-400">Không tìm thấy mã phù hợp</li>}
          {results.map((r) => (
            <li key={r.code}>
              <button
                type="button"
                className="flex w-full items-baseline gap-3 px-3 py-2 text-left hover:bg-brand-50"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(r);
                  setQ("");
                  setOpen(false);
                }}
              >
                <span className="w-16 shrink-0 font-mono text-sm font-semibold text-brand-700">{r.code}</span>
                <span className="text-slate-800">{r.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
