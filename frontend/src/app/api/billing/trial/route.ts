import { createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { and, eq, sql } from "drizzle-orm";
import { requireAuth } from "@/app/api/auth-helpers";
import { db } from "@/db";
import { trialChallenges, userProfiles, users } from "@/db/schema";
import { errorToResponse } from "@/lib/http-error";

function trialReady() {
  return process.env.AGD_VERIFIED_TRIAL_ENABLED === "true" &&
    !!process.env.AUTH_SECRET && !!process.env.RESEND_API_KEY && !!process.env.CONTACT_FROM_EMAIL;
}

function digest(userId: string, nonce: string, code: string) {
  return createHmac("sha256", process.env.AUTH_SECRET!)
    .update(userId + ":" + nonce + ":" + code).digest();
}

export async function GET() {
  return NextResponse.json({ enabled: trialReady() }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  try {
    const { userId, userEmail } = await requireAuth();
    if (!trialReady()) return NextResponse.json({ detail: "Verification unavailable." }, { status: 503 });
    const input = await req.json().catch(() => null);
    if (input?.action !== "send" && (input?.action !== "verify" || typeof input.code !== "string" || !/^\d{6}$/.test(input.code))) {
      return NextResponse.json({ detail: "Enter a six-digit verification code." }, { status: 400 });
    }

    const now = new Date();
    const result = await db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"trial:" + userId}))`);
      const [profile] = await tx.select({ tier: userProfiles.tier, status: userProfiles.account_status })
        .from(userProfiles).innerJoin(users, eq(users.id, userProfiles.user_id))
        .where(and(eq(userProfiles.user_id, userId), eq(users.email, userEmail)));
      if (!profile || profile.status !== "active" || profile.tier !== "Free") {
        return { detail: "Trial is available only to eligible Free accounts.", status: 409 };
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
        return { code, nonce };
      }

      if (!record || record.attempts >= 5 || record.expires_at <= now) {
        return { detail: "Invalid or expired code.", status: 400 };
      }
      if (!timingSafeEqual(digest(userId, record.nonce, input.code), Buffer.from(record.challenge_hash, "hex"))) {
        await tx.update(trialChallenges).set({ attempts: record.attempts + 1 })
          .where(eq(trialChallenges.user_id, userId));
        return { detail: "Invalid or expired code.", status: 400 };
      }
      const [activated] = await tx.update(userProfiles).set({
        tier: "Explorer",
        message_credits_used: 0,
        credits_reset_date: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)),
        updated_at: now,
      }).where(and(eq(userProfiles.user_id, userId), eq(userProfiles.tier, "Free"),
        eq(userProfiles.account_status, "active"))).returning({ tier: userProfiles.tier });
      if (!activated) return { detail: "Account eligibility changed.", status: 409 };
      await tx.update(users).set({ email_verified_at: now }).where(eq(users.id, userId));
      await tx.delete(trialChallenges).where(eq(trialChallenges.user_id, userId));
      return { tier: activated.tier };
    });

    if ("detail" in result) return NextResponse.json({ detail: result.detail }, { status: result.status });
    if ("tier" in result) return NextResponse.json({ ok: true, tier: result.tier });

    const resend = new Resend(process.env.RESEND_API_KEY);
    const delivered = await resend.emails.send({
      from: process.env.CONTACT_FROM_EMAIL!, to: userEmail,
      subject: "رمز تفعيل باقة المستكشف | AGD LAW AI",
      text: `رمز التحقق: ${result.code}\nYour code: ${result.code}\nThe code expires in 10 minutes.`,
    }).catch(() => null);
    if (!delivered || delivered.error) {
      await db.delete(trialChallenges).where(and(eq(trialChallenges.user_id, userId), eq(trialChallenges.nonce, result.nonce)));
      return NextResponse.json({ detail: "Unable to send the verification code." }, { status: 503 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorToResponse(error) ?? NextResponse.json({ detail: "Verification unavailable." }, { status: 500 });
  }
}
