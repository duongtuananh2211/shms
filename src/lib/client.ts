"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

type ApiOptions = { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown };

/** Gọi REST API nội bộ. Ném ApiError với thông báo tiếng Việt từ server. */
export async function api<T = unknown>(url: string, opts: ApiOptions = {}): Promise<T> {
  const res = await fetch(url, {
    method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
    headers: opts.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && typeof window !== "undefined" && !url.startsWith("/api/auth/login")) {
    // Hết phiên: tải lại toàn trang về /login để xóa sạch state phía client
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`${window.location.origin}/login`);
  }
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `Lỗi ${res.status}`, data?.details);
  return data as T;
}

/**
 * Tải dữ liệu từ API, tự tải lại theo chu kỳ nếu có `refreshInterval` (ms).
 * Truyền url = null để tạm không tải. Khi url đổi, `data` cũ được giữ tới khi có dữ liệu mới
 * (`loading` = true trong lúc đó). Với panel chi tiết theo id, hãy render với key={id}.
 */
export function useApi<T>(url: string | null, opts: { refreshInterval?: number } = {}) {
  const [state, setState] = useState<{ url: string | null; data?: T; error: ApiError | null }>({ url: null, error: null });
  const urlRef = useRef(url);
  useEffect(() => {
    urlRef.current = url;
  }, [url]);

  // Chỉ cập nhật state trong callback của promise (không gọi setState đồng bộ trong effect)
  const load = useCallback(
    (u: string) =>
      api<T>(u).then(
        (d) => {
          if (urlRef.current === u) setState({ url: u, data: d, error: null });
        },
        (e) => {
          const err = e instanceof ApiError ? e : new ApiError(0, String(e));
          if (urlRef.current === u) setState((s) => ({ ...s, url: u, error: err }));
        },
      ),
    [],
  );

  useEffect(() => {
    if (!url) return;
    void load(url);
    if (!opts.refreshInterval) return;
    const t = setInterval(() => void load(url), opts.refreshInterval);
    return () => clearInterval(t);
  }, [url, opts.refreshInterval, load]);

  const reload = useCallback(() => (url ? load(url) : Promise.resolve()), [url, load]);
  const setData = useCallback((d: T) => setState((s) => ({ ...s, data: d })), []);

  return {
    data: state.data,
    error: state.url === url ? state.error : null,
    loading: !!url && state.url !== url,
    reload,
    setData,
  };
}

/** Lấy thông báo lỗi dạng chữ từ một exception bất kỳ. */
export function errMsg(e: unknown): string {
  if (e instanceof ApiError) {
    const d = e.details as Record<string, string[] | undefined> | undefined;
    if (d && typeof d === "object" && !Array.isArray(d)) {
      const first = Object.entries(d).find(([, v]) => Array.isArray(v) && v.length);
      if (first) return `${e.message}: ${first[0]} — ${first[1]![0]}`;
    }
    return e.message;
  }
  return e instanceof Error ? e.message : String(e);
}
