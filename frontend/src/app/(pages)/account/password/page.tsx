import { and, eq, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { recentGoogleSignIn } from "@/lib/recentGoogleSignIn";
import { db } from "@/db";
import { users, userProfiles } from "@/db/schema";
import { FirstPasswordForm } from "./FirstPasswordForm";

export default async function PasswordPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?callbackUrl=/account/password");
  const [methods] = await db.select({
    hasPassword: sql<boolean>`${users.password_hash} is not null`,
    hasGoogle: sql<boolean>`${users.google_subject} is not null`,
  }).from(users).innerJoin(userProfiles, eq(users.id, userProfiles.user_id))
    .where(and(eq(users.id, session.user.id), eq(userProfiles.account_status, "active"))).limit(1);
  if (!methods) redirect("/account");

  return <section dir="rtl" className="space-y-4 rounded-xl border bg-white p-5">
    <h1 className="text-xl font-bold">طرق تسجيل الدخول</h1>
    <p><bdi>{session.user.email}</bdi></p>
    {methods.hasGoogle && <p>تسجيل الدخول عبر Google مفعّل.</p>}
    {methods.hasPassword ? <p>تسجيل الدخول بكلمة المرور مفعّل.</p> :
      methods.hasGoogle && <FirstPasswordForm recent={recentGoogleSignIn(session.googleSignedInAt)} email={session.user.email ?? ""} />}
  </section>;
}
