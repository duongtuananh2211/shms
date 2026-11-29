import { redirect } from "next/navigation";
import { getCurrentUser } from "./auth";
import { audit } from "./audit";
import { hasAnyPerm, type PermReq } from "@/lib/rbac";
import { Forbidden } from "@/components/forbidden";

/**
 * Chặn truy cập trang theo quyền ở phía server (bổ sung cho việc ẩn menu).
 * Dùng trong layout.tsx của từng module:
 *   export default function Layout({ children }) {
 *     return <PageGuard perm={["pharmacy", "view"]} name="pharmacy">{children}</PageGuard>;
 *   }
 */
export async function PageGuard({
  perm,
  name,
  children,
}: {
  perm: PermReq | PermReq[];
  name: string;
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!hasAnyPerm(user.permissions, perm)) {
    await audit({ userId: user.id, username: user.username, action: "ACCESS_DENIED", entity: "page", entityId: name, detail: { role: user.role } });
    return <Forbidden />;
  }
  return <>{children}</>;
}
