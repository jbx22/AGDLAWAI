import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { trialChallenges, userProfiles, users } from "@/db/schema";
import { DEFAULT_TABULAR_MODEL } from "./llm/models";
import type { googleIdentity } from "./googleIdentity";

type GoogleIdentity = NonNullable<ReturnType<typeof googleIdentity>>;
type SignInResult = { id: string; email: string; name: string | null } | "notLinked" | "denied";
const accountFields = { id: users.id, email: users.email, name: users.display_name };

export async function resolveGoogleAccount(identity: GoogleIdentity): Promise<SignInResult> {
  try {
    return await db.transaction(async tx => {
      const now = new Date();
      // Google has verified the identity. Mailbox authority remains a separate check for privileged actions.
      const enroll = process.env.AGD_VERIFIED_TRIAL_ENABLED === "true";
      const [created] = await tx.insert(users).values({
        google_subject: identity.subject, email: identity.email, display_name: identity.name,
        email_verified_at: identity.authoritativeEmail ? now : null,
      }).onConflictDoNothing().returning(accountFields);
      if (created) {
        await tx.insert(userProfiles).values({
          user_id: created.id, display_name: created.name,
          tier: enroll ? "Explorer" : "Free",
          tabular_model: DEFAULT_TABULAR_MODEL,
          credits_reset_date: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)),
        });
        return created;
      }

      const findAccount = () => tx.select({
        ...accountFields, status: userProfiles.account_status, verifiedAt: users.email_verified_at,
      }).from(users).leftJoin(userProfiles, eq(userProfiles.user_id, users.id))
        .where(eq(users.google_subject, identity.subject)).limit(1);
      // Email alone never links a Google identity to an existing account.
      const [initial] = await findAccount();
      if (!initial) return "notLinked";
      // Read the current address after taking the same lock as verification.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"trial:" + initial.id}))`);
      const [existing] = await findAccount();
      if (!existing) return "notLinked";
      if (existing.status !== "active") return "denied";
      if (enroll) {
        await tx.update(userProfiles).set({ tier: "Explorer", updated_at: now })
          .where(and(eq(userProfiles.user_id, existing.id), eq(userProfiles.tier, "Free"),
            eq(userProfiles.account_status, "active")));
      }
      if (existing.email !== identity.email) {
        await tx.delete(trialChallenges).where(eq(trialChallenges.user_id, existing.id));
        await tx.update(users).set({ email: identity.email, updated_at: now,
          email_verified_at: identity.authoritativeEmail ? now : null,
        }).where(eq(users.id, existing.id));
      } else if (identity.authoritativeEmail && !existing.verifiedAt) {
        await tx.update(users).set({ email_verified_at: now, updated_at: now })
          .where(and(eq(users.id, existing.id), eq(users.email, identity.email)));
      }
      return { id: existing.id, email: identity.email, name: existing.name };
    });
  } catch (error) {
    // A returning Google user's new email may already belong to another AGD account.
    const cause = error instanceof Error ? error.cause as { code?: string; constraint_name?: string } | undefined : undefined;
    if (cause?.code === "23505" && cause.constraint_name === "users_email_unique") return "notLinked";
    throw error;
  }
}
