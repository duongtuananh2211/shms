import { describe, expect, it } from "vitest";
import { createPatientSchema, slotTimes } from "./reception";

const base = { fullName: "Nguyễn Văn A", dateOfBirth: "1990-05-12", gender: "MALE" as const };
const issues = (input: unknown) => {
  const r = createPatientSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
};

describe("createPatientSchema (UC05)", () => {
  it("hợp lệ với các trường bắt buộc", () => {
    expect(issues(base)).toEqual([]);
  });
  it("bắt buộc họ tên", () => {
    expect(issues({ ...base, fullName: "   " })).toContain("fullName");
  });
  it("ngày sinh không được ở tương lai", () => {
    expect(issues({ ...base, dateOfBirth: "2999-01-01" })).toContain("dateOfBirth");
  });
  it("CCCD phải đúng 12 chữ số, bỏ trống thì bỏ qua", () => {
    expect(issues({ ...base, nationalId: "12345" })).toContain("nationalId");
    expect(issues({ ...base, nationalId: "" })).toEqual([]);
  });
  it("có số thẻ BHYT thì bắt buộc chọn mức hưởng", () => {
    expect(issues({ ...base, insuranceNumber: "DN4797912345678" })).toContain("insuranceRate");
    expect(issues({ ...base, insuranceNumber: "DN4797912345678", insuranceRate: 80 })).toEqual([]);
  });
  it("mức hưởng BHYT chỉ nhận 80, 95, 100", () => {
    expect(issues({ ...base, insuranceNumber: "DN4797912345678", insuranceRate: 70 })).toContain("insuranceRate");
  });
});

describe("slotTimes (UC06)", () => {
  it("20 khung giờ 30 phút từ 07:00 đến 16:30", () => {
    expect(slotTimes).toHaveLength(20);
    expect(slotTimes[0]).toBe("07:00");
    expect(slotTimes[1]).toBe("07:30");
    expect(slotTimes.at(-1)).toBe("16:30");
  });
});
