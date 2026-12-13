import { createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { validAccountEmail } from "@/lib/accountEmail";
import { deliverEmail, verifiedExplorerEnabled } from "@/lib/contact-mail";
import { and, eq, isNull, sql } from "drizzle-orm";
import { requireAuth } from "@/app/api/auth-helpers";
import { db } from "@/db";
import { trialChallenges, userProfiles, users } from "@/db/schema";
import { errorToResponse } from "@/lib/http-error";

function digest(userId: string, nonce: string, code: string) {
  return createHmac("sha256", process.env.AUTH_SECRET!)
    .update(userId + ":" + nonce + ":" + code).digest();
}

export async function GET() {
  return NextResponse.json({ enabled: verifiedExplorerEnabled() }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  try {
    const { userId, userEmail } = await requireAuth();
    if (!validAccountEmail(userEmail)) return NextResponse.json({ detail: "A single email address is required." }, { status: 400 });
    if (!verifiedExplorerEnabled()) return NextResponse.json({ detail: "Verification unavailable." }, { status: 503 });
    const input = await req.json().catch(() => null);
    if (input?.action !== "send" && (input?.action !== "verify" || typeof input.code !== "string" || !/^\d{6}$/.test(input.code))) {
      return NextResponse.json({ detail: "Enter a six-digit verification code." }, { status: 400 });
    }

    const now = new Date();
    const result = await db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"trial:" + userId}))`);
      const [profile] = await tx.select({ tier: userProfiles.tier, status: userProfiles.account_status, verifiedAt: users.email_verified_at })
        .from(userProfiles).innerJoin(users, eq(users.id, userProfiles.user_id))
        .where(and(eq(userProfiles.user_id, userId), eq(users.email, userEmail))).for("update", { of: userProfiles });
      const verifyOnly = profile?.tier === "Explorer" && !profile.verifiedAt;
      if (!profile || profile.status !== "active" || (profile.tier !== "Free" && !verifyOnly)) {
        return { detail: "This account is not eligible for email verification here.", status: 409 };
      }

      const [record] = await tx.select().from(trialChallenges).where(eq(trialChallenges.user_id, userId));
      if (input.action === "send") {
        if (record && now.getTime() - record.sent_at.getTime() < 60000) {
          return { detail: "Please wait before requesting another code.", status: 429 };
        }
        const code = String(randomInt(100000, 1000000));
        const nonce = randomUUID();
        const fields = {
          nonce, challenge_hash: digest(userId, nonce, code).toString("hex"),
          sent_at: now, expires_at: new Date(now.getTime() + 600000), attempts: 0,
        };
        await tx.insert(trialChallenges).values({ user_id: userId, ...fields })
          .onConflictDoUpdate({ target: trialChallenges.user_id, set: fields });
        return { code, nonce, verifyOnly };
      }

      if (!record || record.attempts >= 5 || record.expires_at <= now) {
        return { detail: "Invalid or expired code.", status: 400 };
      }
      if (!timingSafeEqual(digest(userId, record.nonce, input.code), Buffer.from(record.challenge_hash, "hex"))) {
        await tx.update(trialChallenges).set({ attempts: record.attempts + 1 })
          .where(eq(trialChallenges.user_id, userId));
        return { detail: "Invalid or expired code.", status: 400 };
      }
      if (!verifyOnly) {
        await tx.update(userProfiles).set({
          tier: "Explorer",
          message_credits_used: 0,
          credits_reset_date: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)),
          updated_at: now,
        }).where(eq(userProfiles.user_id, userId));
      }
      // An existing Explorer code proves mailbox ownership only; never write its profile.
      await tx.update(users).set({ email_verified_at: now })
        .where(and(eq(users.id, userId), eq(users.email, userEmail), isNull(users.email_verified_at)));
      await tx.delete(trialChallenges).where(eq(trialChallenges.user_id, userId));
      return { tier: "Explorer" as const };
    });

    if ("detail" in result) return NextResponse.json({ detail: result.detail }, { status: result.status });
    if ("tier" in result) return NextResponse.json({ ok: true, tier: result.tier });

    const delivered = await deliverEmail(userEmail, {
      subject: result.verifyOnly
        ? "رمز التحقق من البريد الإلكتروني | AGD LAW AI email verification"
        : "رمز تفعيل باقة المستكشف | AGD LAW AI Explorer verification",
      text: `رمز التحقق: ${result.code}\nYour verification code is ${result.code}.\nينتهي الرمز خلال 10 دقائق. The code expires in 10 minutes.`,
    }).catch(() => false);
    if (!delivered) {
      await db.delete(trialChallenges).where(and(eq(trialChallenges.user_id, userId), eq(trialChallenges.nonce, result.nonce)));
      return NextResponse.json({ detail: "Unable to send the verification code." }, { status: 503 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorToResponse(error) ?? NextResponse.json({ detail: "Verification unavailable." }, { status: 500 });
  }
}
