"use client";

import { useState } from "react";
import Link from "next/link";
import { Monitor } from "lucide-react";
import { PageHeader, Tabs } from "@/components/ui";
import { PatientsTab } from "@/components/reception/patients-tab";
import { AppointmentsTab } from "@/components/reception/appointments-tab";
import { QueueTab } from "@/components/reception/queue-tab";
import type { Patient } from "@/components/reception/shared";

type Tab = "patients" | "appointments" | "queue";

// UC05 Đăng ký bệnh nhân, UC06 Đặt lịch khám, UC07 Cấp số thứ tự, UC08 Gọi số
export default function ReceptionPage() {
  const [tab, setTab] = useState<Tab>("patients");
  const [bookFor, setBookFor] = useState<Patient | null>(null);

  return (
    <div>
      <PageHeader
        title="Tiếp đón"
        subtitle="Đăng ký bệnh nhân, đặt lịch khám, cấp số thứ tự"
        actions={<Link href="/reception/display" target="_blank" className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-[15px] font-medium text-slate-700 hover:bg-slate-50"><Monitor className="size-4" /> Màn hình gọi số</Link>}
      />
      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        tabs={[
          { key: "patients", label: "Bệnh nhân" },
          { key: "appointments", label: "Lịch hẹn" },
          { key: "queue", label: "Hàng chờ" },
        ]}
      />
      {tab === "patients" && <PatientsTab onBook={(p) => { setBookFor(p); setTab("appointments"); }} />}
      {tab === "appointments" && <AppointmentsTab initialPatient={bookFor} onPatientConsumed={() => setBookFor(null)} />}
      {tab === "queue" && <QueueTab />}
    </div>
  );
}
