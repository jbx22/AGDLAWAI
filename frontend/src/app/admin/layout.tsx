import { redirect } from "next/navigation";
import { getAdminPrincipal } from "@/lib/admin";
import { auth } from "@/lib/auth";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?callbackUrl=/admin");
  const principal = await getAdminPrincipal(session);
  if (!principal) redirect("/assistant");
  return <>{children}</>;
}
