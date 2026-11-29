import { PageGuard } from "@/server/page-guard";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <PageGuard perm={["accounts", "manage"]} name="admin">{children}</PageGuard>;
}
