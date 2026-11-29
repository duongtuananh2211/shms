# SHMS – Hệ thống quản lý bệnh viện thông minh (bản MVP)

Bài tập lớn môn Quản lý dự án phần mềm – Nhóm 3. Mã nguồn bản MVP theo báo cáo
`Nhom_3_Bao_cao.docx` (Phần VI: Quá trình triển khai, thực thi dự án).

> **Trạng thái: Pha 1 – Ngoại trú** (mốc M3; phạm vi bàn giao theo yêu cầu thay đổi CR04 ngày 29/11/2026). Repo hiện chỉ gồm đăng nhập – phân quyền, tiếp đón – lịch khám – lấy số,
> khám – chẩn đoán – kê đơn (UC01–UC11). Các pha sau sẽ được bổ sung dần, xem [Lộ trình](#lộ-trình).

## Công nghệ (Bảng 33)

| Thành phần | Công nghệ |
|---|---|
| Giao diện + API | Next.js 16 (React 19, TypeScript), Tailwind CSS |
| Truy cập dữ liệu | Prisma ORM 6 |
| Cơ sở dữ liệu | PostgreSQL 16 |
| Xác thực | JWT (cookie HttpOnly, có thời hạn), bcrypt |
| Triển khai | Docker Compose |
| Quản lý mã nguồn | GitHub |

Kiến trúc nhiều lớp (mục 3.1): giao diện React (`src/app/(app)`) → REST API (`src/app/api`) →
nghiệp vụ (`src/server/services`) → Prisma → PostgreSQL. LIS/PACS, cổng BHYT, chữ ký số, bộ giả lập
thiết bị IoT thuộc các pha sau.

## Cài đặt bản demo (mục 6)

Yêu cầu: máy có Docker.

```bash
cp .env.example .env      # chỉnh JWT_SECRET, mật khẩu CSDL
docker compose up --build
```

Hệ thống tự tạo CSDL, nạp dữ liệu mẫu (50 bệnh nhân, 100 loại thuốc, 3 khoa, 40 giường, lịch sử khám 14 ngày)
và mở tại **http://localhost:3000**.

Nạp lại dữ liệu mẫu từ đầu: `docker compose exec app sh -c "SEED_FORCE=1 npx tsx prisma/seed.ts"`.

## Tài khoản demo (Bảng 40)

Mật khẩu chung: **`Demo@123`** (đổi bằng biến `DEMO_PASSWORD` trước lần chạy đầu). Không dùng cho môi trường thật.

| Vai trò | Tên đăng nhập | Ghi chú |
|---|---|---|
| Quản trị | `admin` | Toàn quyền quản trị |
| Tiếp đón | `tiepdon` | Quầy tiếp đón |
| Bác sĩ | `bacsi` | Phòng khám Nội (`bacsi2` Ngoại, `bacsi3` Nhi) |
| Điều dưỡng | `dieuduong` | Khoa Hồi sức (`dieuduong2` Khoa Nội) |
| Kỹ thuật viên CLS | `ktv` | Khoa Xét nghiệm |
| Dược sĩ | `duocsi` | Khoa Dược |
| Thu ngân | `thungan` | Quầy viện phí |
| Ban giám đốc | `giamdoc` | Chỉ xem dashboard, báo cáo |

## Chức năng Pha 1 (UC01–UC11)

| # | Nhóm chức năng | Trang | Use case |
|---|---|---|---|
| 1 | Đăng nhập, RBAC | `/login`, `/admin/*`, `/account/password` | UC01–UC04 |
| 2 | Bệnh nhân, lịch khám, lấy số | `/reception`, `/reception/display` | UC05–UC08 |
| 3 | Khám, chẩn đoán, kê đơn | `/encounters` | UC09–UC11 |

Khi kê đơn, bác sĩ tra danh mục thuốc và tồn kho ở chế độ chỉ đọc (`/api/medicines`). Quản lý kho thuộc Pha 3.

## Lộ trình

| Pha | Nội dung | Use case | Trạng thái |
|---|---|---|---|
| 1 | Ngoại trú: đăng nhập – RBAC, tiếp đón, khám – kê đơn | UC01–UC11 | ✅ Đã có |
| 2 | Hồ sơ bệnh án điện tử (EMR), nhập viện, giường | UC12–UC15 | Chưa đưa lên |
| 3 | Cận lâm sàng, dược – kho, viện phí | UC16–UC25 | Chưa đưa lên |
| 4 | Sinh hiệu IoT (giả lập), dashboard KPI | UC26–UC30 | Chưa đưa lên |

Lược đồ CSDL (`prisma/schema.prisma`) và dữ liệu mẫu đã thiết kế cho cả 4 pha từ giai đoạn thiết kế, nên có sẵn
các bảng của pha sau. Ma trận phân quyền cũng đầy đủ: các vai trò như điều dưỡng, KTV, dược sĩ, thu ngân, ban giám đốc
đăng nhập được nhưng chưa có chức năng nào ở Pha 1.

Phân quyền theo vai trò (Bảng 35) kiểm tra ở cả giao diện (ẩn menu, chặn trang) và API (403 + ghi nhật ký).
Ma trận nằm ở `src/lib/rbac.ts`, quản trị viên chỉnh được tại `/admin/roles`.

## Phát triển trên máy

```bash
npm install
docker run -d --name shms-dev-db -e POSTGRES_USER=shms -e POSTGRES_PASSWORD=shms -e POSTGRES_DB=shms -p 5432:5432 postgres:16-alpine
cp .env.example .env      # sửa DATABASE_URL=postgresql://shms:shms@localhost:5432/shms?schema=public
npm run db:deploy && npm run db:seed
npm run dev               # http://localhost:3000
```

| Lệnh | Mục đích |
|---|---|
| `npm test` | Kiểm thử đơn vị (kiểm tra dữ liệu bệnh nhân, khung giờ đặt lịch) |
| `npm run smoke` | Chạy kịch bản demo Bảng 37 và test case TC01–TC08 qua API (cần server đang chạy) |
| `npm run typecheck` / `npm run lint` | Kiểm tra kiểu và quy tắc mã |
| `npm run db:migrate` | Tạo migration khi sửa `prisma/schema.prisma` |
| `npm run db:reset` | Xóa và nạp lại dữ liệu mẫu |

Quy ước mã nguồn và hợp đồng API giữa các module: [`docs/CONVENTIONS.md`](docs/CONVENTIONS.md).

## Quy ước làm việc (mục 4 – Lập trình)

- Nhánh: `main` (phát hành), `develop` (tích hợp), `feature/*` (từng chức năng); PR vào `develop`, tech lead review.
- Commit: `feat: ...`, `fix: ...`, `docs: ...`.
- Không đưa mật khẩu, khóa bí mật vào mã nguồn — dùng `.env` (đã có trong `.gitignore`).
