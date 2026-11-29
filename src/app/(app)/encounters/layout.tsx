import { PageGuard } from "@/server/page-guard";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <PageGuard perm={["encounters", "view"]} name="encounters">
      {children}
    </PageGuard>
  );
}
