import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import { ADMIN_COOKIE } from "@/lib/session";

// Route guard. A stale key still gets through here, but every API call then 401s back to sign-in.
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  if (!(await cookies()).has(ADMIN_COOKIE)) redirect("/admin/login");
  return <Shell>{children}</Shell>;
}
