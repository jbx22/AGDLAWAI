import { sandboxAccount } from "@/lib/billing/sandbox";
import { NextResponse } from "next/server";
import { requireAuth } from "@/app/api/auth-helpers";
import { errorToResponse } from "@/lib/http-error";
import { db } from "@/db";
import { subscriptions } from "@/db/schema";
import { and, desc, eq, inArray } from "drizzle-orm";

export async function GET() {
  try {
    const { userId } = await requireAuth();
    const sandbox = sandboxAccount(userId);
    const records = await db.select({ plan: subscriptions.plan_id, tier: subscriptions.tier, end: subscriptions.current_period_end,
        reference: subscriptions.provider_invoice_id, amount: subscriptions.amount_cents, currency: subscriptions.currency, date: subscriptions.started_at })
      .from(subscriptions).where(and(eq(subscriptions.user_id,userId), eq(subscriptions.provider, sandbox ? "moyasar_test" : "moyasar"),
        inArray(subscriptions.status, sandbox ? ["test_paid"] : ["paid","active"]))).orderBy(desc(subscriptions.created_at)).limit(12);
    const record = records[0];
    const end = record?.end ?? null;
    return NextResponse.json({ sandbox, plan: record?.plan ?? null, tier: record?.tier ?? null,
      currentPeriodEnd: end?.toISOString() ?? null,
      status: !end ? "unknown" : end.getTime() > Date.now() ? "active" : "expired",
      invoices: records.map(({ reference, plan, amount, currency, date }) => ({ reference, plan, amount, currency, date })),
      automaticRenewal: false }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return errorToResponse(error) ?? NextResponse.json({ detail: "Subscription status unavailable" }, { status: 503 });
  }
}
