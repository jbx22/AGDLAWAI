import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { subscriptions, userProfiles } from "@/db/schema";
import { getBillingPlan, paidInvoiceTerms } from "@/lib/billing/plans";
import { and, eq, sql } from "drizzle-orm";

type MoyasarCallback = {
    id?: string;
    status?: string;
    amount?: number;
    currency?: string;
    metadata?: {
        plan_id?: string;
        user_id?: string;
        tier?: string;
        monthly_ai_limit?: string;
    };
};

type VerifiedInvoice = MoyasarCallback & {
    id: string;
    status: string;
};

const MOYASAR_INVOICES_URL = "https://api.moyasar.com/v1/invoices";

function basicAuth(secretKey: string): string {
    return `Basic ${Buffer.from(`${secretKey}:`).toString("base64")}`;
}

async function fetchVerifiedInvoice(invoiceId: string): Promise<VerifiedInvoice | null> {
    const secretKey = process.env.MOYASAR_SECRET_KEY?.trim();
    if (!secretKey) return null;

    const response = await fetch(`${MOYASAR_INVOICES_URL}/${encodeURIComponent(invoiceId)}`, {
        headers: {
            Authorization: basicAuth(secretKey),
            Accept: "application/json",
        },
        cache: "no-store",
    });
    if (!response.ok) return null;
    const invoice = (await response.json()) as VerifiedInvoice;
    return invoice.id === invoiceId ? invoice : null;
}

async function applyPaidSubscription(payload: MoyasarCallback | null): Promise<boolean> {
    const planId = payload?.metadata?.plan_id;
    const plan = getBillingPlan(planId);
    const userId = payload?.metadata?.user_id;
    if (!payload?.id || payload.status !== "paid" || !plan || !userId ||
        plan.id !== planId || payload.currency !== "SAR") {
        return false;
    }

    const terms = paidInvoiceTerms(plan, payload.amount, payload.metadata?.monthly_ai_limit);
    if (!terms) return false;

    // Sandbox payments never grant production access or appear in paid invoice history.
    if (process.env.MOYASAR_SECRET_KEY?.trim().startsWith("sk_test_")) return true;

    return db.transaction(async (tx) => {
        // Serialize callbacks for a user, including concurrent GET/POST retries.
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"moyasar:" + userId}))`);
        const existing = await tx.select({ id: subscriptions.id })
            .from(subscriptions)
            .where(and(eq(subscriptions.provider, "moyasar"),
                eq(subscriptions.provider_invoice_id, payload.id!)))
            .limit(1);
        if (existing.length > 0) return true;

        const periodEnd = new Date();
        periodEnd.setMonth(periodEnd.getMonth() + 1);
        const updated = await tx.update(userProfiles)
            .set({
                tier: plan.tier,
                monthly_ai_limit: plan.id === "founder_pro"
                    ? sql`case when ${userProfiles.tier} = 'Founder Pro' then ${userProfiles.monthly_ai_limit} else ${terms.limit}::integer end`
                    : terms.limit,
                updated_at: new Date(),
            })
            .where(eq(userProfiles.user_id, userId))
            .returning({ limit: userProfiles.monthly_ai_limit });
        if (updated.length !== 1) throw new Error("Payment account profile not found");

        await tx.insert(subscriptions).values({
            user_id: userId,
            provider: "moyasar",
            provider_invoice_id: payload.id,
            plan_id: plan.id,
            tier: plan.tier,
            status: "paid",
            amount_cents: terms.amount,
            currency: "SAR",
            current_period_end: periodEnd,
            metadata: { id: payload.id, status: payload.status, plan_id: plan.id, monthly_ai_limit: updated[0].limit },
        });
        return true;
    });
}

export async function POST(req: NextRequest) {
    const payload = (await req.json().catch(() => null)) as MoyasarCallback | null;
    if (!payload?.id) {
        return NextResponse.json({ ok: false, detail: "Invoice id required" }, { status: 400 });
    }

    const verified = await fetchVerifiedInvoice(payload.id);
    if (!verified) {
        return NextResponse.json({ ok: false, detail: "Payment verification unavailable" }, { status: 503 });
    }

    const applied = await applyPaidSubscription(verified);
    return NextResponse.json({ ok: applied }, { status: applied ? 200 : 422 });
}

export async function GET(req: NextRequest) {
    const id = req.nextUrl.searchParams.get("id") ?? undefined;
    const verified = id ? await fetchVerifiedInvoice(id) : null;
    const applied = verified ? await applyPaidSubscription(verified) : false;
    return NextResponse.redirect(new URL(`/subscription?payment=${applied && process.env.MOYASAR_SECRET_KEY?.trim().startsWith("sk_test_") ? "test_return" : applied ? "success" : "pending"}`, process.env.AUTH_URL || req.url), 303);
}
