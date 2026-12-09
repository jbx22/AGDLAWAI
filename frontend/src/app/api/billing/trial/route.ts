import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireAuth } from "@/app/api/auth-helpers";
import { errorToResponse } from "@/lib/http-error";
import { db } from "@/db";
import { userProfiles } from "@/db/schema";
import { and, eq } from "drizzle-orm";

export async function GET() {
  return NextResponse.json({ enabled: process.env.AGD_VERIFIED_TRIAL_ENABLED === "true" }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    if (process.env.AGD_VERIFIED_TRIAL_ENABLED !== "true") {
      return NextResponse.json({ detail: "Verified trial is not enabled." }, { status: 503 });
    }
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return NextResponse.json({ detail: "Verification unavailable." }, { status: 503 });
    const [profile] = await db.select({ tier: userProfiles.tier, status: userProfiles.account_status })
      .from(userProfiles).where(eq(userProfiles.user_id, user.userId)).limit(1);
    if (!profile || profile.status !== "active" || profile.tier !== "Free") {
      return NextResponse.json({ detail: "Trial is available only to eligible Free accounts." }, { status: 409 });
    }
    const input = await req.json();
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    if (input.action === "send") {
      const { error } = await client.auth.signInWithOtp({ email: user.userEmail, options: { shouldCreateUser: false } });
      if (error) return NextResponse.json({ detail: "Unable to send code. Please try later." }, { status: 429 });
      return NextResponse.json({ ok: true });
    }
    if (input.action !== "verify" || typeof input.code !== "string" || !/^\d{6}$/.test(input.code)) {
      return NextResponse.json({ detail: "Enter a six-digit verification code." }, { status: 400 });
    }
    const { data, error } = await client.auth.verifyOtp({ email: user.userEmail, token: input.code, type: "email" });
    if (error || data.user?.id !== user.userId) return NextResponse.json({ detail: "Invalid or expired code." }, { status: 400 });
    const result = await db.update(userProfiles).set({ tier: "Explorer", message_credits_used: 0,
      credits_reset_date: new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, 1)), updated_at: new Date() })
      .where(and(eq(userProfiles.user_id, user.userId), eq(userProfiles.tier, "Free"), eq(userProfiles.account_status, "active")))
      .returning({ tier: userProfiles.tier });
    return result.length === 1 ? NextResponse.json({ ok: true, tier: "Explorer" }) :
      NextResponse.json({ detail: "Account eligibility changed." }, { status: 409 });
  } catch (err) {
    return errorToResponse(err) ?? NextResponse.json({ detail: "Verification unavailable." }, { status: 500 });
  }
}
