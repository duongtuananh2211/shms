// Kiểu dữ liệu và nhãn dùng chung cho module khám bệnh.

export type Patient = {
  id: number; code: string; fullName: string; dateOfBirth: string; gender: "MALE" | "FEMALE" | "OTHER";
  phone?: string | null; address?: string | null; insuranceNumber: string | null; insuranceRate: number | null;
};

export type Medicine = { id: number; code: string; name: string; activeIngredient: string | null; unit: string; price: number };

export type PrescriptionItem = { id: number; medicineId: number; quantity: number; dosage: string; unitPrice: number; medicine: Medicine };
export type Prescription = {
  id: number; code: string; status: "PENDING" | "DISPENSED" | "CANCELLED"; note: string | null; items: PrescriptionItem[];
};

export type Encounter = {
  id: number; code: string; status: "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  patientId: number; doctorId: number; startedAt: string; completedAt: string | null;
  symptoms: string | null; examination: string | null; pulse: number | null; temperature: number | null; bloodPressure: string | null;
  diagnosisCode: string | null; diagnosis: { code: string; name: string } | null; diagnosisNote: string | null; conclusion: string | null;
  patient: Patient;
  clinic: { id: number; name: string };
  doctor: { id: number; fullName: string };
  ticket: { id: number; number: number } | null;
  prescription: Prescription | null;
};

export type EncounterRow = Omit<Encounter, "prescription" | "clinic"> & { clinic: { id: number; name: string } };

export type Lookups = {
  clinics: { id: number; name: string }[];
  wards: { id: number; name: string; bedCount?: number }[];
};
