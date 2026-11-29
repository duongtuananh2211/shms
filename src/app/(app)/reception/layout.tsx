import { PageGuard } from "@/server/page-guard";

export default function ReceptionLayout({ children }: { children: React.ReactNode }) {
  return <PageGuard perm={["reception", "view"]} name="reception">{children}</PageGuard>;
}
