import { redirect } from "next/navigation";
import { getAdminPrincipal } from "@/lib/admin";
import { auth } from "@/lib/auth";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?callbackUrl=/super-admin");
  const principal = await getAdminPrincipal(session);
  if (!principal || principal.role !== "super_admin") redirect("/assistant");
  return <><nav className="px-5 py-2 text-sm"><a className="underline" href="/super-admin/account-erasure">Account deletion review</a></nav>{children}</>;
}
