import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/app/api/auth-helpers";
import { db } from "@/db";
import { userProfiles, users } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { getTierPolicy } from "@/lib/billing/plans";
import { envRoleForEmail } from "@/lib/admin";
import { errorToResponse } from "@/lib/http-error";
import { getUserApiKeyStatus } from "@/lib/userApiKeys";

const DEFAULT_TABULAR_MODEL = "deepseek-v4-flash";

// GET /api/user/profile
export async function GET(req: NextRequest) {
  try {
    const { userId, userEmail } = await requireAuth();

    const now = new Date();
    const nextReset = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));

    // Graceful fallback if database is not configured (local dev)
    if (!process.env.DATABASE_URL) {
      return NextResponse.json({
        displayName: null,
        organisation: null,
        messageCreditsUsed: 0,
        creditsResetDate: nextReset,
        monthlyAiLimit: getTierPolicy("Free").monthlyAiRequests,
        creditsRemaining: getTierPolicy("Free").monthlyAiRequests,
        tier: "Free",
        emailVerified: false,
        role: "user",
        accountStatus: "active",
        suspensionReason: null,
        tabularModel: "gpt-5.6-luna",
        apiKeyStatus: {
          deepseek: !!process.env.DEEPSEEK_API_KEY?.trim(),
          claude: false,
          gemini: false,
          openai: !!process.env.OPENAI_API_KEY?.trim(),
          sources: {
            deepseek: process.env.DEEPSEEK_API_KEY?.trim() ? "env" : null,
            claude: null,
            gemini: null,
            openai: process.env.OPENAI_API_KEY?.trim() ? "env" : null,
          },
        },
      });
    }

    let profile = await db
      .select({
        display_name: userProfiles.display_name,
        organisation: userProfiles.organisation,
        message_credits_used: userProfiles.message_credits_used,
        credits_reset_date: userProfiles.credits_reset_date,
        tier: userProfiles.tier,
        monthly_ai_limit: userProfiles.monthly_ai_limit,
        role: userProfiles.role,
        account_status: userProfiles.account_status,
        suspension_reason: userProfiles.suspension_reason,
        tabular_model: userProfiles.tabular_model,
      })
      .from(userProfiles)
      .where(eq(userProfiles.user_id, userId))
      .limit(1);

    // Auto-create profile if missing
    if (profile.length === 0) {
      await db.insert(userProfiles).values({
        user_id: userId,
        tabular_model: DEFAULT_TABULAR_MODEL,
      });
      profile = await db
        .select({
          display_name: userProfiles.display_name,
          organisation: userProfiles.organisation,
          message_credits_used: userProfiles.message_credits_used,
          credits_reset_date: userProfiles.credits_reset_date,
          tier: userProfiles.tier,
        monthly_ai_limit: userProfiles.monthly_ai_limit,
          role: userProfiles.role,
          account_status: userProfiles.account_status,
          suspension_reason: userProfiles.suspension_reason,
          tabular_model: userProfiles.tabular_model,
        })
        .from(userProfiles)
        .where(eq(userProfiles.user_id, userId))
        .limit(1);
    }

    const row = profile[0];
    if (!row) {
      return NextResponse.json({ detail: "Profile not found" }, { status: 500 });
    }

    // The counter rolls over lazily on the first request of the new month.
    const due = row.credits_reset_date <= now;
    const creditsUsed = due ? 0 : row.message_credits_used;
    const tier = row.tier || "Free";
    const [owner] = await db.select({ verifiedAt: users.email_verified_at }).from(users).where(eq(users.id, userId));
    const envRole = owner?.verifiedAt ? envRoleForEmail(userEmail) : null;
    const role =
      envRole === "super_admin" || row.role === "super_admin"
        ? "super_admin"
        : envRole === "admin" || row.role === "admin"
          ? "admin"
          : "user";
    const policy = getTierPolicy(tier, row.monthly_ai_limit);
    return NextResponse.json({
      displayName: row.display_name,
      organisation: row.organisation,
      messageCreditsUsed: creditsUsed,
      creditsResetDate: due ? nextReset : row.credits_reset_date,
      monthlyAiLimit: policy.monthlyAiRequests,
      creditsRemaining: Math.max(policy.monthlyAiRequests - creditsUsed, 0),
      tier,
      emailVerified: Boolean(owner?.verifiedAt),
      role,
      accountStatus: row.account_status || "active",
      suspensionReason: row.suspension_reason,
      tabularModel: row.tabular_model || DEFAULT_TABULAR_MODEL,
      apiKeyStatus: await getUserApiKeyStatus(userId),
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err: any) {
    const response = errorToResponse(err);
    if (response) return response;
    console.error("GET /api/user/profile error:", err);
    return NextResponse.json({ detail: "Internal server error" }, { status: 500 });
  }
}

// PATCH /api/user/profile
export async function PATCH(req: NextRequest) {
  try {
    const { userId } = await requireAuth();
    const body = await req.json();

    const update: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };

    if ("displayName" in body) {
      update.display_name = body.displayName?.trim() || null;
    }
    if ("organisation" in body) {
      update.organisation = body.organisation?.trim() || null;
    }
    if ("tabularModel" in body) {
      update.tabular_model = body.tabularModel;
    }

    // Ensure profile row exists
    const existing = await db
      .select({ user_id: userProfiles.user_id })
      .from(userProfiles)
      .where(eq(userProfiles.user_id, userId))
      .limit(1);

    if (existing.length === 0) {
      await db.insert(userProfiles).values({
        user_id: userId,
        tabular_model: DEFAULT_TABULAR_MODEL,
        ...update,
      });
    } else {
      await db
        .update(userProfiles)
        .set(update)
        .where(eq(userProfiles.user_id, userId));
    }

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    const response = errorToResponse(err);
    if (response) return response;
    console.error("PATCH /api/user/profile error:", err);
    return NextResponse.json({ detail: "Internal server error" }, { status: 500 });
  }
}
