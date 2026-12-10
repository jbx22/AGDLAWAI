import { and, eq, exists, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/db";
import { users, userProfiles } from "@/db/schema";
import { auth } from "@/lib/auth";
import { passwordFields, validPassword } from "@/lib/accountPasswords";
import { recentGoogleSignIn } from "@/lib/recentGoogleSignIn";

export async function POST(request: Request) {
  const origin = new URL(process.env.AUTH_URL || request.url).origin;
  if (request.headers.get("origin") !== origin || !request.headers.get("content-type")?.startsWith("application/json")) {
    return new Response(null, { status: 403 });
  }
  const session = await auth();
  if (!session?.user?.id || !session.user.email || !recentGoogleSignIn(session.googleSignedInAt)) {
    return new Response(null, { status: 401 });
  }
  const input = await request.json().catch(() => null);
  if (!validPassword(input?.password)) return new Response(null, { status: 400 });

  const activeProfile = db.select({ id: userProfiles.id }).from(userProfiles)
    .where(and(eq(userProfiles.user_id, users.id), eq(userProfiles.account_status, "active")));
  const updated = await db.update(users).set({ ...await passwordFields(input.password), updated_at: new Date() })
    .where(and(eq(users.id, session.user.id), eq(users.email, session.user.email), exists(activeProfile),
      isNotNull(users.google_subject), isNull(users.password_hash), isNull(users.password_salt)))
    .returning({ id: users.id });
  return new Response(null, { status: updated.length ? 204 : 409 });
}
