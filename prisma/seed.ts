/**
 * Nạp dữ liệu mẫu cho bản demo MVP (mục 6 – Cài đặt và triển khai):
 * ~50 bệnh nhân, 100 loại thuốc, 3 khoa, 40 giường, tài khoản demo theo Bảng 40,
 * cùng dữ liệu lịch sử 14 ngày để dashboard KPI có số liệu.
 *
 * Chạy: npm run db:seed        (bỏ qua nếu CSDL đã có dữ liệu)
 *       SEED_FORCE=1 npm run db:seed   (xóa sạch và nạp lại)
 */
import { PrismaClient, Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { ROLES, ROLE_LABELS, allPermissionCodes, defaultPermissions } from "../src/lib/rbac";
import { dateKey, startOfDayVN, addDays } from "../src/lib/format";

const prisma = new PrismaClient();

// PRNG cố định để dữ liệu mẫu giống nhau mỗi lần nạp
let seed = 20261129;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
const pad = (n: number, w = 6) => String(n).padStart(w, "0");

// ───────── Danh mục ─────────

const CLINICS = [
  { code: "PK-NOI", name: "Phòng khám Nội", room: "P.101", examFee: 39_000 },
  { code: "PK-NGOAI", name: "Phòng khám Ngoại", room: "P.102", examFee: 39_000 },
  { code: "PK-NHI", name: "Phòng khám Nhi", room: "P.103", examFee: 39_000 },
  { code: "PK-TMH", name: "Phòng khám Tai Mũi Họng", room: "P.104", examFee: 39_000 },
];

// 3 khoa, 40 giường
const WARDS = [
  { code: "K-NOI", name: "Khoa Nội tổng hợp", bedRate: 250_000, beds: 16 },
  { code: "K-NGOAI", name: "Khoa Ngoại tổng hợp", bedRate: 280_000, beds: 14 },
  { code: "K-HSTC", name: "Khoa Hồi sức tích cực", bedRate: 650_000, beds: 10 },
];

const ICD10: [string, string][] = [
  ["A09", "Tiêu chảy và viêm dạ dày – ruột nguồn gốc nhiễm khuẩn"],
  ["B34.9", "Nhiễm virus, không đặc hiệu"],
  ["E11", "Đái tháo đường type 2"],
  ["E78.5", "Tăng lipid máu, không đặc hiệu"],
  ["I10", "Tăng huyết áp vô căn (nguyên phát)"],
  ["I20.9", "Cơn đau thắt ngực, không đặc hiệu"],
  ["I25.1", "Bệnh tim do xơ vữa động mạch"],
  ["I50.9", "Suy tim, không đặc hiệu"],
  ["I63.9", "Nhồi máu não, không đặc hiệu"],
  ["J00", "Viêm mũi họng cấp (cảm thường)"],
  ["J02.9", "Viêm họng cấp, không đặc hiệu"],
  ["J03.9", "Viêm amidan cấp, không đặc hiệu"],
  ["J06.9", "Nhiễm trùng hô hấp trên cấp, không đặc hiệu"],
  ["J18.9", "Viêm phổi, không đặc hiệu"],
  ["J20.9", "Viêm phế quản cấp, không đặc hiệu"],
  ["J30.4", "Viêm mũi dị ứng, không đặc hiệu"],
  ["J44.9", "Bệnh phổi tắc nghẽn mạn tính, không đặc hiệu"],
  ["J45.9", "Hen phế quản, không đặc hiệu"],
  ["K21.9", "Bệnh trào ngược dạ dày – thực quản không viêm thực quản"],
  ["K29.7", "Viêm dạ dày, không đặc hiệu"],
  ["K35.8", "Viêm ruột thừa cấp khác và không đặc hiệu"],
  ["K59.0", "Táo bón"],
  ["K80.2", "Sỏi túi mật không viêm túi mật"],
  ["M17.9", "Thoái hóa khớp gối, không đặc hiệu"],
  ["M54.5", "Đau thắt lưng"],
  ["M79.1", "Đau cơ"],
  ["N18.9", "Bệnh thận mạn, không đặc hiệu"],
  ["N20.0", "Sỏi thận"],
  ["N39.0", "Nhiễm khuẩn đường tiết niệu, vị trí không xác định"],
  ["R05", "Ho"],
  ["R10.4", "Đau bụng khác và không đặc hiệu"],
  ["R50.9", "Sốt, không đặc hiệu"],
  ["R51", "Đau đầu"],
  ["S06.0", "Chấn động não"],
  ["S52.5", "Gãy đầu dưới xương quay"],
  ["S82.0", "Gãy xương bánh chè"],
  ["T14.0", "Tổn thương nông vùng cơ thể không xác định"],
  ["A90", "Sốt Dengue (sốt xuất huyết cổ điển)"],
  ["A91", "Sốt xuất huyết Dengue"],
  ["H66.9", "Viêm tai giữa, không đặc hiệu"],
  ["J01.9", "Viêm xoang cấp, không đặc hiệu"],
  ["L23.9", "Viêm da tiếp xúc dị ứng, nguyên nhân không đặc hiệu"],
  ["Z00.0", "Khám sức khỏe tổng quát"],
];

const SERVICES: { code: string; name: string; type: "LAB" | "IMAGING"; price: number }[] = [
  { code: "XN-CTM", name: "Tổng phân tích tế bào máu ngoại vi (công thức máu)", type: "LAB", price: 46_200 },
  { code: "XN-GLU", name: "Định lượng Glucose máu", type: "LAB", price: 21_500 },
  { code: "XN-HBA1C", name: "Định lượng HbA1c", type: "LAB", price: 101_000 },
  { code: "XN-URE", name: "Định lượng Urê máu", type: "LAB", price: 21_500 },
  { code: "XN-CRE", name: "Định lượng Creatinin máu", type: "LAB", price: 21_500 },
  { code: "XN-AST", name: "Đo hoạt độ AST (GOT)", type: "LAB", price: 21_500 },
  { code: "XN-ALT", name: "Đo hoạt độ ALT (GPT)", type: "LAB", price: 21_500 },
  { code: "XN-LIPID", name: "Bộ mỡ máu (Cholesterol, Triglycerid, HDL, LDL)", type: "LAB", price: 107_600 },
  { code: "XN-NT", name: "Tổng phân tích nước tiểu", type: "LAB", price: 27_400 },
  { code: "XN-CRP", name: "Định lượng CRP", type: "LAB", price: 53_800 },
  { code: "XN-DENGUE", name: "Test nhanh Dengue NS1", type: "LAB", price: 130_000 },
  { code: "CDHA-XQN", name: "Chụp X-quang ngực thẳng", type: "IMAGING", price: 65_400 },
  { code: "CDHA-SAOB", name: "Siêu âm ổ bụng tổng quát", type: "IMAGING", price: 43_900 },
  { code: "CDHA-ECG", name: "Điện tim thường (ECG)", type: "IMAGING", price: 32_800 },
  { code: "CDHA-CTSO", name: "Chụp CT sọ não không tiêm thuốc cản quang", type: "IMAGING", price: 522_000 },
  { code: "CDHA-SATIM", name: "Siêu âm tim", type: "IMAGING", price: 222_000 },
];

// 100 loại thuốc: tên, hoạt chất, đơn vị, giá
const MEDICINE_BASE: [string, string, string, number][] = [
  ["Paracetamol 500mg", "Paracetamol", "viên", 500],
  ["Efferalgan 500mg", "Paracetamol", "viên sủi", 3_200],
  ["Panadol Extra", "Paracetamol + Caffeine", "viên", 1_400],
  ["Ibuprofen 400mg", "Ibuprofen", "viên", 900],
  ["Meloxicam 7.5mg", "Meloxicam", "viên", 700],
  ["Diclofenac 50mg", "Diclofenac natri", "viên", 450],
  ["Celecoxib 200mg", "Celecoxib", "viên", 2_500],
  ["Amoxicillin 500mg", "Amoxicillin", "viên", 1_100],
  ["Augmentin 625mg", "Amoxicillin + Acid clavulanic", "viên", 14_500],
  ["Cefuroxim 500mg", "Cefuroxim", "viên", 6_800],
  ["Cefixim 200mg", "Cefixim", "viên", 4_200],
  ["Azithromycin 500mg", "Azithromycin", "viên", 8_500],
  ["Clarithromycin 500mg", "Clarithromycin", "viên", 9_800],
  ["Ciprofloxacin 500mg", "Ciprofloxacin", "viên", 1_800],
  ["Levofloxacin 500mg", "Levofloxacin", "viên", 7_600],
  ["Metronidazol 250mg", "Metronidazol", "viên", 350],
  ["Doxycyclin 100mg", "Doxycyclin", "viên", 900],
  ["Ceftriaxon 1g", "Ceftriaxon", "lọ", 18_000],
  ["Omeprazol 20mg", "Omeprazol", "viên", 650],
  ["Esomeprazol 40mg", "Esomeprazol", "viên", 4_800],
  ["Pantoprazol 40mg", "Pantoprazol", "viên", 3_900],
  ["Domperidon 10mg", "Domperidon", "viên", 420],
  ["Gaviscon", "Natri alginat + Natri bicarbonat", "gói", 5_900],
  ["Phosphalugel", "Nhôm phosphat", "gói", 4_300],
  ["Smecta", "Diosmectit", "gói", 3_700],
  ["Oresol", "Glucose + Điện giải", "gói", 1_900],
  ["Loperamid 2mg", "Loperamid", "viên", 400],
  ["Duphalac", "Lactulose", "gói", 4_100],
  ["Amlodipin 5mg", "Amlodipin", "viên", 450],
  ["Nifedipin 20mg", "Nifedipin", "viên", 950],
  ["Losartan 50mg", "Losartan", "viên", 1_200],
  ["Telmisartan 40mg", "Telmisartan", "viên", 2_800],
  ["Enalapril 5mg", "Enalapril", "viên", 380],
  ["Perindopril 5mg", "Perindopril", "viên", 3_900],
  ["Bisoprolol 2.5mg", "Bisoprolol", "viên", 1_350],
  ["Metoprolol 50mg", "Metoprolol", "viên", 1_100],
  ["Furosemid 40mg", "Furosemid", "viên", 300],
  ["Spironolacton 25mg", "Spironolacton", "viên", 1_600],
  ["Hydrochlorothiazid 25mg", "Hydrochlorothiazid", "viên", 320],
  ["Atorvastatin 20mg", "Atorvastatin", "viên", 1_500],
  ["Rosuvastatin 10mg", "Rosuvastatin", "viên", 2_900],
  ["Fenofibrat 160mg", "Fenofibrat", "viên", 2_400],
  ["Aspirin 81mg", "Acid acetylsalicylic", "viên", 350],
  ["Clopidogrel 75mg", "Clopidogrel", "viên", 2_600],
  ["Nitroglycerin 2.5mg", "Nitroglycerin", "viên", 1_900],
  ["Metformin 850mg", "Metformin", "viên", 600],
  ["Gliclazid 30mg MR", "Gliclazid", "viên", 1_700],
  ["Glimepirid 2mg", "Glimepirid", "viên", 1_900],
  ["Sitagliptin 100mg", "Sitagliptin", "viên", 11_500],
  ["Insulin Mixtard 30", "Insulin người hỗn hợp", "lọ", 115_000],
  ["Salbutamol 2mg", "Salbutamol", "viên", 250],
  ["Ventolin xịt 100mcg", "Salbutamol", "bình", 78_000],
  ["Seretide 25/250", "Salmeterol + Fluticason", "bình", 285_000],
  ["Budesonid khí dung 0.5mg", "Budesonid", "ống", 13_800],
  ["Montelukast 10mg", "Montelukast", "viên", 4_900],
  ["Theophyllin 100mg", "Theophyllin", "viên", 600],
  ["Acetylcystein 200mg", "Acetylcystein", "gói", 1_200],
  ["Ambroxol 30mg", "Ambroxol", "viên", 450],
  ["Bromhexin 8mg", "Bromhexin", "viên", 300],
  ["Dextromethorphan 15mg", "Dextromethorphan", "viên", 650],
  ["Cetirizin 10mg", "Cetirizin", "viên", 350],
  ["Loratadin 10mg", "Loratadin", "viên", 380],
  ["Fexofenadin 180mg", "Fexofenadin", "viên", 3_500],
  ["Chlorpheniramin 4mg", "Chlorpheniramin", "viên", 120],
  ["Prednisolon 5mg", "Prednisolon", "viên", 250],
  ["Methylprednisolon 16mg", "Methylprednisolon", "viên", 3_100],
  ["Dexamethason 0.5mg", "Dexamethason", "viên", 150],
  ["Vitamin C 500mg", "Acid ascorbic", "viên", 400],
  ["Vitamin B1 B6 B12", "Thiamin + Pyridoxin + Cyanocobalamin", "viên", 900],
  ["Calci D", "Calci carbonat + Vitamin D3", "viên", 2_200],
  ["Sắt Folic", "Sắt fumarat + Acid folic", "viên", 1_100],
  ["Kali clorid 600mg", "Kali clorid", "viên", 900],
  ["Magnesi B6", "Magnesi lactat + Vitamin B6", "viên", 700],
  ["Glucosamin 500mg", "Glucosamin", "viên", 1_500],
  ["Alpha Chymotrypsin", "Chymotrypsin", "viên", 900],
  ["Eperison 50mg", "Eperison", "viên", 1_800],
  ["Mephenesin 500mg", "Mephenesin", "viên", 700],
  ["Diazepam 5mg", "Diazepam", "viên", 300],
  ["Rotunda 30mg", "Rotundin", "viên", 450],
  ["Piracetam 800mg", "Piracetam", "viên", 1_100],
  ["Betahistin 16mg", "Betahistin", "viên", 2_100],
  ["Cinnarizin 25mg", "Cinnarizin", "viên", 300],
  ["Sertralin 50mg", "Sertralin", "viên", 4_800],
  ["Natri clorid 0.9% 500ml", "Natri clorid", "chai", 11_000],
  ["Glucose 5% 500ml", "Glucose", "chai", 12_500],
  ["Ringer lactat 500ml", "Ringer lactat", "chai", 13_500],
  ["Natri clorid 0.9% nhỏ mắt", "Natri clorid", "lọ", 2_800],
  ["Tobramycin nhỏ mắt 0.3%", "Tobramycin", "lọ", 32_000],
  ["Otipax nhỏ tai", "Phenazon + Lidocain", "lọ", 68_000],
  ["Xylometazolin 0.05% xịt mũi", "Xylometazolin", "lọ", 21_000],
  ["Povidon iod 10%", "Povidon iod", "chai", 25_000],
  ["Fucidin cream 2%", "Acid fusidic", "tuýp", 72_000],
  ["Acyclovir 400mg", "Acyclovir", "viên", 1_900],
  ["Fluconazol 150mg", "Fluconazol", "viên", 6_500],
  ["Albendazol 400mg", "Albendazol", "viên", 2_900],
  ["Tramadol 50mg", "Tramadol", "viên", 1_300],
  ["Morphin 10mg/ml", "Morphin", "ống", 9_800],
  ["Heparin 25000UI", "Heparin natri", "lọ", 98_000],
  ["Enoxaparin 40mg", "Enoxaparin", "bơm tiêm", 89_000],
  ["Adrenalin 1mg/ml", "Epinephrin", "ống", 4_500],
];

const HO = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Võ", "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô", "Dương", "Lý"];
const DEM_NAM = ["Văn", "Đức", "Minh", "Quang", "Hữu", "Thành", "Công", "Ngọc"];
const DEM_NU = ["Thị", "Ngọc", "Thu", "Thanh", "Minh", "Phương", "Hồng", "Kim"];
const TEN_NAM = ["An", "Bình", "Cường", "Dũng", "Hải", "Hùng", "Khoa", "Long", "Nam", "Phong", "Quân", "Sơn", "Tuấn", "Việt", "Hoàng", "Thắng"];
const TEN_NU = ["Anh", "Chi", "Dung", "Hà", "Hạnh", "Hương", "Lan", "Linh", "Mai", "Nga", "Oanh", "Phương", "Thảo", "Trang", "Vy", "Yến"];
const DIA_CHI = ["TP. Thái Bình", "H. Vũ Thư", "H. Kiến Xương", "H. Tiền Hải", "H. Đông Hưng", "H. Quỳnh Phụ", "H. Hưng Hà", "H. Thái Thụy"];
const SYMPTOMS = ["Sốt, ho, đau họng 3 ngày", "Đau đầu, chóng mặt", "Đau bụng vùng thượng vị", "Ho kéo dài, khó thở nhẹ", "Đau khớp gối hai bên", "Tức ngực khi gắng sức", "Mệt mỏi, khát nhiều, tiểu nhiều", "Tiêu chảy 2 ngày", "Đau lưng", "Ngạt mũi, chảy nước mũi"];

async function wipe() {
  // Xóa theo thứ tự phụ thuộc
  const tables = [
    "audit_logs", "vital_alerts", "vital_signs", "vital_monitors", "payments", "invoice_items", "invoices",
    "stock_transactions", "medicine_batches", "prescription_items", "prescriptions", "service_results", "service_orders",
    "admissions", "encounters", "queue_tickets", "queue_counters", "appointments", "patients", "beds", "users",
    "wards", "clinics", "medicines", "service_catalog", "icd10_codes", "role_permissions", "permissions", "roles", "code_sequences",
  ];
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY CASCADE`);
}

async function main() {
  const force = process.env.SEED_FORCE === "1";
  if (!force && (await prisma.role.count()) > 0) {
    console.log("[seed] CSDL đã có dữ liệu — bỏ qua (đặt SEED_FORCE=1 để nạp lại).");
    return;
  }
  if (force) await wipe();
  const password = process.env.DEMO_PASSWORD || "Demo@123";
  const hash = await bcrypt.hash(password, 10);

  // ── Quyền và vai trò (Bảng 35)
  await prisma.permission.createMany({ data: allPermissionCodes() });
  const perms = await prisma.permission.findMany();
  const permId = new Map(perms.map((p) => [p.code, p.id]));
  const roleId: Record<string, number> = {};
  for (const code of ROLES) {
    const r = await prisma.role.create({ data: { code, name: ROLE_LABELS[code] } });
    roleId[code] = r.id;
    await prisma.rolePermission.createMany({ data: defaultPermissions(code).map((c) => ({ roleId: r.id, permissionId: permId.get(c)! })) });
  }

  // ── Danh mục
  await prisma.clinic.createMany({ data: CLINICS });
  const clinics = await prisma.clinic.findMany({ orderBy: { id: "asc" } });
  await prisma.icd10.createMany({ data: ICD10.map(([code, name]) => ({ code, name })) });
  await prisma.serviceCatalog.createMany({ data: SERVICES });
  const services = await prisma.serviceCatalog.findMany();

  const wards: { id: number; code: string; name: string; bedRate: number }[] = [];
  for (const w of WARDS) {
    const ward = await prisma.ward.create({ data: { code: w.code, name: w.name, bedRate: w.bedRate } });
    await prisma.bed.createMany({ data: Array.from({ length: w.beds }, (_, i) => ({ wardId: ward.id, code: `G${String(i + 1).padStart(2, "0")}` })) });
    wards.push(ward);
  }
  const icu = wards[2];

  // ── Tài khoản demo (Bảng 40) + một số nhân sự bổ sung
  const mk = (username: string, fullName: string, role: string, extra: Partial<Prisma.UserUncheckedCreateInput> = {}) =>
    prisma.user.create({ data: { username, fullName, passwordHash: hash, roleId: roleId[role], ...extra } });
  await mk("admin", "Quản trị hệ thống", "ADMIN");
  await mk("tiepdon", "Nguyễn Thị Hoa", "RECEPTION", { clinicId: clinics[0].id });
  const doctor = await mk("bacsi", "BS. Trần Văn Minh", "DOCTOR", { clinicId: clinics[0].id });
  await mk("dieuduong", "ĐD. Lê Thị Thu", "NURSE", { wardId: icu.id });
  const ktv = await mk("ktv", "KTV. Phạm Văn Long", "LAB");
  const pharmacist = await mk("duocsi", "DS. Vũ Thị Lan", "PHARMACIST");
  const cashier = await mk("thungan", "Đỗ Thị Mai", "CASHIER");
  await mk("giamdoc", "TS. Hoàng Văn Nam", "DIRECTOR");
  const doctor2 = await mk("bacsi2", "BS. Ngô Thị Hạnh", "DOCTOR", { clinicId: clinics[1].id });
  const doctor3 = await mk("bacsi3", "BS. Đặng Quang Huy", "DOCTOR", { clinicId: clinics[2].id });
  await mk("dieuduong2", "ĐD. Bùi Văn Tâm", "NURSE", { wardId: wards[0].id });
  const doctors = [doctor, doctor2, doctor3];

  // ── 100 loại thuốc, mỗi loại 1–2 lô
  const today = dateKey();
  const medicines: Awaited<ReturnType<typeof prisma.medicine.create>>[] = [];
  for (let i = 0; i < MEDICINE_BASE.length; i++) {
    const [name, ingredient, unit, price] = MEDICINE_BASE[i];
    const m = await prisma.medicine.create({
      data: { code: `T${pad(i + 1, 4)}`, name, activeIngredient: ingredient, unit, price, minStock: unit === "viên" ? 200 : 20 },
    });
    medicines.push(m);
    const lowStock = i % 23 === 7; // vài thuốc sắp hết để có cảnh báo
    const batches = rnd() < 0.5 ? 1 : 2;
    for (let b = 0; b < batches; b++) {
      const nearExpiry = b === 0 && i % 17 === 3; // vài lô cận hạn
      const qty = lowStock ? int(5, 30) : unit === "viên" || unit === "viên sủi" ? int(500, 3000) : int(40, 300);
      const batch = await prisma.medicineBatch.create({
        data: {
          medicineId: m.id,
          batchNo: `L${today.slice(2, 4)}${pad(i + 1, 3)}${b + 1}`,
          expiryDate: startOfDayVN(addDays(today, nearExpiry ? int(10, 40) : int(200, 900))),
          quantity: qty,
        },
      });
      await prisma.stockTransaction.create({
        data: { medicineId: m.id, batchId: batch.id, type: "IMPORT", quantity: qty, userId: pharmacist.id, note: "Tồn đầu kỳ", createdAt: startOfDayVN(addDays(today, -20)) },
      });
    }
  }

  // ── 50 bệnh nhân (~75% có BHYT)
  const patients: Awaited<ReturnType<typeof prisma.patient.create>>[] = [];
  for (let i = 0; i < 50; i++) {
    const male = rnd() < 0.5;
    const fullName = `${pick(HO)} ${pick(male ? DEM_NAM : DEM_NU)} ${pick(male ? TEN_NAM : TEN_NU)}`;
    const year = int(1940, 2022);
    const hasIns = rnd() < 0.75;
    const rate = hasIns ? pick([80, 80, 80, 95, 100]) : null;
    patients.push(
      await prisma.patient.create({
        data: {
          code: `BN${pad(i + 1)}`,
          fullName,
          dateOfBirth: new Date(Date.UTC(year, int(0, 11), int(1, 28))),
          gender: male ? "MALE" : "FEMALE",
          nationalId: year <= 2012 ? `0340${String(year).slice(2)}${pad(int(0, 999999), 6)}` : null,
          phone: `09${pad(int(0, 99999999), 8)}`,
          address: pick(DIA_CHI) + ", Thái Bình",
          insuranceNumber: hasIns ? `${rate === 100 ? "TE" : rate === 95 ? "HT" : "GD"}4${pad(int(0, 9999999999), 10)}` : null,
          insuranceRate: rate,
          insuranceExpiry: hasIns ? startOfDayVN(addDays(today, int(30, 365))) : null,
        },
      }),
    );
  }
  await prisma.codeSequence.create({ data: { name: "BN", value: patients.length } });

  // ── Lịch sử 14 ngày: lượt khám, số thứ tự, chỉ định, đơn thuốc, hóa đơn
  let lk = 0, dt = 0, hd = 0, ticketSeq = 0;
  const icdCodes = ICD10.map(([c]) => c);
  for (let d = 14; d >= 1; d--) {
    const day = addDays(today, -d);
    const visits = int(10, 22);
    const counters = new Map<number, number>();
    for (let v = 0; v < visits; v++) {
      const p = pick(patients);
      const clinic = pick(clinics.slice(0, 3));
      const doc = doctors[clinics.indexOf(clinic)] ?? doctor;
      const num = (counters.get(clinic.id) ?? 0) + 1;
      counters.set(clinic.id, num);
      const created = new Date(startOfDayVN(day).getTime() + (7 * 60 + int(0, 540)) * 60_000);
      const waitMin = int(15, 85) - Math.round((14 - d) * 2); // thời gian chờ giảm dần qua các ngày
      const called = new Date(created.getTime() + Math.max(8, waitMin) * 60_000);
      const finished = new Date(called.getTime() + int(8, 25) * 60_000);
      const ticket = await prisma.queueTicket.create({
        data: { clinicId: clinic.id, patientId: p.id, date: day, number: num, status: "DONE", createdAt: created, calledAt: called, finishedAt: finished },
      });
      ticketSeq++;
      const enc = await prisma.encounter.create({
        data: {
          code: `LK${pad(++lk)}`, patientId: p.id, doctorId: doc.id, clinicId: clinic.id, ticketId: ticket.id,
          symptoms: pick(SYMPTOMS), diagnosisCode: pick(icdCodes), conclusion: "Điều trị ngoại trú, tái khám sau 7 ngày",
          status: "COMPLETED", startedAt: called, completedAt: finished,
        },
      });
      const items: { type: "EXAM" | "SERVICE" | "MEDICINE"; description: string; quantity: number; unitPrice: number; refId?: number }[] = [
        { type: "EXAM", description: `Khám bệnh – ${clinic.name}`, quantity: 1, unitPrice: clinic.examFee, refId: enc.id },
      ];
      if (rnd() < 0.5) {
        const s = pick(services);
        const order = await prisma.serviceOrder.create({
          data: { patientId: p.id, encounterId: enc.id, serviceId: s.id, orderedById: doc.id, status: "COMPLETED", price: s.price, orderedAt: called },
        });
        await prisma.serviceResult.create({ data: { orderId: order.id, resultText: "Trong giới hạn bình thường", conclusion: "Bình thường", performedById: ktv.id, createdAt: finished } });
        items.push({ type: "SERVICE", description: s.name, quantity: 1, unitPrice: s.price, refId: order.id });
      }
      if (rnd() < 0.8) {
        const meds = [pick(medicines), pick(medicines)].filter((m, i, a) => a.findIndex((x) => x.id === m.id) === i);
        const pres = await prisma.prescription.create({
          data: {
            code: `DT${pad(++dt)}`, encounterId: enc.id, doctorId: doc.id, status: "DISPENSED", createdAt: finished,
            dispensedAt: new Date(finished.getTime() + 20 * 60_000), dispensedById: pharmacist.id,
            items: { create: meds.map((m) => ({ medicineId: m.id, quantity: int(5, 20), dosage: "Ngày 2 lần, sau ăn", unitPrice: m.price })) },
          },
          include: { items: true },
        });
        for (const it of pres.items) {
          const m = meds.find((x) => x.id === it.medicineId)!;
          items.push({ type: "MEDICINE", description: m.name, quantity: it.quantity, unitPrice: it.unitPrice, refId: m.id });
        }
      }
      const total = items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
      const rate = p.insuranceRate ?? 0;
      const insuranceAmount = Math.round((total * rate) / 100);
      const paidAt = new Date(finished.getTime() + 10 * 60_000);
      const inv = await prisma.invoice.create({
        data: {
          code: `HD${pad(++hd)}`, patientId: p.id, encounterId: enc.id, total, insuranceRate: rate, insuranceAmount, patientAmount: total - insuranceAmount,
          status: "PAID", createdById: cashier.id, createdAt: finished, paidAt,
          items: { create: items.map((i) => ({ ...i, amount: i.quantity * i.unitPrice })) },
        },
      });
      await prisma.payment.create({
        data: { invoiceId: inv.id, amount: total - insuranceAmount, method: pick(["CASH", "CASH", "CARD", "TRANSFER"] as const), transactionRef: `GD${day.replace(/-/g, "")}${pad(hd)}`, cashierId: cashier.id, paidAt },
      });
    }
    for (const [clinicId, last] of counters) await prisma.queueCounter.create({ data: { clinicId, date: day, last } });
  }

  // ── Bệnh nhân đang nằm viện (để sơ đồ giường và công suất giường có số liệu)
  let nv = 0;
  const beds = await prisma.bed.findMany({ orderBy: [{ wardId: "asc" }, { id: "asc" }] });
  const inpatients = patients.slice(30, 50);
  const occupyPlan = [9, 7, 4]; // số giường đang có người theo khoa
  let pi = 0;
  for (let w = 0; w < wards.length; w++) {
    const wardBeds = beds.filter((b) => b.wardId === wards[w].id);
    // Để trống giường G01, G02 khoa HSTC cho kịch bản demo bước 8
    const candidates = w === 2 ? wardBeds.slice(2) : wardBeds;
    for (let k = 0; k < occupyPlan[w] && pi < inpatients.length; k++, pi++) {
      const bed = candidates[k];
      if (bed.status === "OCCUPIED") continue;
      const admittedAt = startOfDayVN(addDays(today, -int(1, 6)));
      await prisma.admission.create({
        data: {
          code: `NV${pad(++nv)}`, patientId: inpatients[pi].id, doctorId: pick(doctors).id, wardId: wards[w].id, bedId: bed.id,
          reason: pick(["Viêm phổi cần theo dõi", "Tăng huyết áp chưa kiểm soát", "Theo dõi sau mổ ruột thừa", "Suy tim mất bù", "Sốt xuất huyết Dengue"]),
          status: "ADMITTED", requestedAt: admittedAt, admittedAt,
        },
      });
      await prisma.bed.update({ where: { id: bed.id }, data: { status: "OCCUPIED" } });
      bed.status = "OCCUPIED";
    }
  }
  // Một bệnh nhân đã ra viện (lịch sử)
  await prisma.admission.create({
    data: {
      code: `NV${pad(++nv)}`, patientId: patients[5].id, doctorId: doctor.id, wardId: wards[0].id, reason: "Viêm dạ dày cấp",
      status: "DISCHARGED", requestedAt: startOfDayVN(addDays(today, -10)), admittedAt: startOfDayVN(addDays(today, -10)),
      dischargedAt: startOfDayVN(addDays(today, -7)), dischargeNote: "Ổn định, ra viện",
    },
  });

  await prisma.codeSequence.createMany({
    data: [
      { name: "LK", value: lk },
      { name: "DT", value: dt },
      { name: "HD", value: hd },
      { name: "NV", value: nv },
    ],
  });

  console.log(
    `[seed] Xong: ${patients.length} bệnh nhân, ${medicines.length} thuốc, ${wards.length} khoa, ${beds.length} giường, ` +
      `${lk} lượt khám lịch sử, ${ticketSeq} số thứ tự, ${nv} lượt nhập viện. Mật khẩu demo: ${password}`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
