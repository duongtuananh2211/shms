# SHMS – Quy ước mã nguồn và hợp đồng API giữa các module

Nguồn yêu cầu: `../homeworks/btl/Nhom_X_Bao_cao.docx` (Bảng 31 use case, Bảng 32 phi chức năng,
Bảng 34 dữ liệu, Bảng 35 RBAC, Bảng 37 kịch bản demo, Bảng 38 test case TC01–TC20).

## Kiến trúc phân lớp (mục 3.1 báo cáo)

| Lớp | Vị trí | Ghi chú |
|---|---|---|
| Giao diện | `src/app/(app)/<module>/**` | Client component (`"use client"`), gọi REST API bằng `api()` / `useApi()` từ `@/lib/client` |
| API | `src/app/api/**/route.ts` | Mỏng: parse input (zod) → gọi service → trả JSON. Luôn bọc bằng `route()` |
| Nghiệp vụ | `src/server/services/<module>.ts` | Logic nghiệp vụ, transaction |
| Truy cập dữ liệu | `prisma` từ `@/server/db` | Prisma ORM → PostgreSQL |

## Next.js 16 — khác bản cũ
- `middleware.ts` đã đổi tên thành `src/proxy.ts` (đã có, không sửa).
- `params` trong route handler là Promise — wrapper `route()` đã `await` sẵn, nhận `params` dạng object.
- Không dùng `RouteContext` / `PageProps` global type (cần typegen); dùng generic của `route<{ id: string }>()`.
- Page động: `useParams()` từ `next/navigation` trong client component.
- Tài liệu kèm theo: `node_modules/next/dist/docs/`.

## API route
```ts
import { z } from "zod";
import { route, parseBody, queryOf, intId, badRequest, conflict, notFound } from "@/server/api";

export const GET = route({ perm: ["reception", "view"] }, async ({ req, user }) => {
  const q = z.object({ q: z.string().optional() }).parse(queryOf(req));
  return listPatients(q);               // object/array → JSON 200
});

export const POST = route<{ id: string }>({ perm: [["encounters", "manage"], ["reception", "manage"]] }, // chỉ cần thỏa 1
  async ({ req, params, user, ip }) => {
    const id = intId(params.id);
    const body = await parseBody(req, schema); // ZodError → 400 tự động
    throw conflict("Giường đang có người", { bedId }); // → 409 { error, details }
  });
```
- Lỗi trả về dạng `{ error: string (tiếng Việt), details?: any }`. ZodError → 400, Prisma P2002 → 409, P2025 → 404.
- Thiếu quyền → wrapper tự trả 403 **và ghi nhật ký ACCESS_DENIED** (TC03). Không tự kiểm tra lại.
- `manage` bao hàm `view`. Ma trận quyền: `src/lib/rbac.ts`.
- Ghi nhật ký: `audit({ userId: user.id, username: user.username, action, entity, entityId, detail, ip })` từ `@/server/audit`.
  Bắt buộc `action: "VIEW_PATIENT_RECORD"`, `entity: "patient"`, `entityId: patientId` khi xem hồ sơ/bệnh án (TC20).
- Mã nghiệp vụ: `await nextCode(tx, "LK")` → `LK000232` (prefix: BN bệnh nhân, LK lượt khám, DT đơn thuốc, NV nhập viện, HD hóa đơn, GD giao dịch).
- Ngày giờ theo giờ Việt Nam: `dateKey()`, `startOfDayVN()`, `addDays()` từ `@/lib/format`.
- Tồn kho khả dụng (lô còn hạn): `availableStock(ids, tx?)` từ `@/server/stock`.
- Thao tác ghi nhiều bảng → `prisma.$transaction(async (tx) => {...})`. Chống ghi đồng thời bằng
  `updateMany({ where: { id, status: "AVAILABLE" } })` rồi kiểm tra `count`, hoặc SQL nguyên tử.

## Trang giao diện
- Mỗi module có `layout.tsx` server component bọc `PageGuard`:
  ```tsx
  import { PageGuard } from "@/server/page-guard";
  export default function L({ children }: { children: React.ReactNode }) {
    return <PageGuard perm={["pharmacy", "view"]} name="pharmacy">{children}</PageGuard>;
  }
  ```
- Thành phần dùng chung: `@/components/ui` (Button, Input, Select, Textarea, Field, Card, PageHeader, Badge, Table/THead/TBody/Tr/Th/Td,
  Modal, Alert, Loading, Empty, Stat, Tabs, InfoRow, Spinner, cn), `useToast()` từ `@/components/toast`,
  `useSession()`, `useCan()`, `<Can perm>` từ `@/components/session`, icon từ `lucide-react`.
- `useApi<T>(url, { refreshInterval })` → `{ data, error, loading, reload, setData }`. `api<T>(url, { method, body })` ném `ApiError`; hiển thị lỗi bằng `toast.error(errMsg(e))`.
- Định dạng: `formatMoney`, `formatDate`, `formatDateTime`, `formatTime`, `ageOf`, `GENDER_LABELS` từ `@/lib/format`.
- Giao diện tiếng Việt, chữ rõ, ít thao tác; nút hành động chỉ hiện khi `useCan()(fn, "manage")`.
- Không sửa file dùng chung (schema, rbac, api.ts, auth, ui.tsx, nav.ts, shell). Cần thay đổi → báo lại.

## Hợp đồng API giữa các module

### Tiếp đón (module 2) — `/api/patients`, `/api/appointments`, `/api/queue`
- `GET /api/patients?q=&page=` → `{ items: Patient[], total }` (perm view: reception | encounters | inpatient | billing)
- `GET /api/patients/:id` → Patient (ghi VIEW_PATIENT_RECORD)
- `GET /api/queue?clinicId=&date=&status=` → `QueueTicket & { patient }[]` (perm reception:view | encounters:view)
- `PATCH /api/queue/:id` `{ status: "SKIPPED" | "WAITING" }` (perm reception:manage | encounters:manage)
- Dịch vụ dùng chung: `issueTicket(tx, { patientId, clinicId, appointmentId? })` trong `src/server/services/queue.ts`

### Khám bệnh (module 3) — `/api/encounters`
- `POST /api/encounters` `{ ticketId }` → gọi số vào khám: ticket → `IN_PROGRESS`, `calledAt = now`, tạo Encounter (perm encounters:manage)

### Nội trú (module 4) — `/api/admissions`
- `POST /api/admissions` `{ patientId, encounterId?, wardId, reason }` → Admission `WAITING_BED` (perm inpatient:manage; bác sĩ có quyền này)
- `GET /api/patients/:id/record` → hồ sơ bệnh án tổng hợp (perm inpatient:view | encounters:view), ghi VIEW_PATIENT_RECORD
- Trang hồ sơ: `/records/:patientId`

### Dược (module 6) — `/api/medicines`
- `GET /api/medicines?q=&lowStock=1&limit=` → `{ id, code, name, activeIngredient, unit, price, minStock, available, nearestExpiry }[]`
  (perm pharmacy:view | encounters:view) — dùng cho ô tìm thuốc khi kê đơn

### Dữ liệu sinh hiệu (module 8) — thiết bị IoT
- Thiết bị gửi kèm header `x-device-key: $IOT_DEVICE_KEY` (không dùng phiên đăng nhập)
- `GET /api/iot/monitors` → `{ deviceCode, admissionId, scenario }[]`; `POST /api/iot/vitals` `{ deviceCode, heartRate, spo2, systolic, diastolic, temperature }`

## Kiểm tra
- `npx tsc --noEmit` (lọc theo file của mình), `npx eslint <thư mục của mình>`, `npm test` (vitest, file `*.test.ts` trong `src/`).
- Dev server dùng chung đang chạy ở http://localhost:3000 (tự nạp lại khi sửa file). Không dừng, không chạy thêm `next dev`/`next build`.
- Đăng nhập bằng curl: `curl -c /tmp/x.jar -X POST localhost:3000/api/auth/login -H 'Content-Type: application/json' -d '{"username":"bacsi","password":"Demo@123"}'`
  Tài khoản: admin, tiepdon, bacsi, bacsi2, bacsi3, dieuduong, dieuduong2, ktv, duocsi, thungan, giamdoc — mật khẩu `Demo@123`.
- CSDL dev dùng chung: được tạo dữ liệu thử, **không** chạy seed lại / SEED_FORCE / migrate / sửa schema.
