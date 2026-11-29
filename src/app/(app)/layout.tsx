import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { SessionProvider } from "@/components/session";
import { ToastProvider } from "@/components/toast";
import { AppShell } from "@/components/shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <SessionProvider user={user}>
      <ToastProvider>
        <AppShell>{children}</AppShell>
      </ToastProvider>
    </SessionProvider>
  );
}
