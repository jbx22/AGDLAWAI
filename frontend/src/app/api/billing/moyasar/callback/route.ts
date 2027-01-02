import { sandboxAccount } from "@/lib/billing/sandbox";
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
        source?: string;
        checkout_id?: string;
        sandbox_activation?: string;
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
    if (!secretKey || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(invoiceId)) return null;

    const response = await fetch(`${MOYASAR_INVOICES_URL}/${encodeURIComponent(invoiceId)}`, {
        signal: AbortSignal.timeout(12000),
        headers: {
            Authorization: basicAuth(secretKey),
            Accept: "application/json",
        },
        cache: "no-store",
    }).catch(() => null);
    if (!response?.ok) return null;
    const invoice = (await response.json()) as VerifiedInvoice;
    return invoice.id === invoiceId ? invoice : null;
}

async function applyPaidSubscription(payload: MoyasarCallback | null): Promise<boolean> {
    const planId = payload?.metadata?.plan_id;
    const plan = getBillingPlan(planId);
    const userId = payload?.metadata?.user_id;
    if (!payload?.id || payload.status !== "paid" || !plan || !userId ||
        plan.id !== planId || payload.currency !== "SAR" || !/^[0-9a-f-]{36}$/i.test(userId)) {
        return false;
    }

    const terms = paidInvoiceTerms(plan, payload.amount, payload.metadata?.monthly_ai_limit);
    if (!terms || payload.metadata?.source !== "agd-law-ai") return false;

    const sandbox = process.env.MOYASAR_SECRET_KEY?.trim().startsWith("sk_test_");
    // Require authorization at both checkout and settlement. Old test invoices stay inert.
    if (sandbox && (!sandboxAccount(userId) || payload.metadata.sandbox_activation !== "yes")) return true;
    const provider = sandbox ? "moyasar_test" : "moyasar";

    return db.transaction(async (tx) => {
        // Serialize callbacks for a user, including concurrent GET/POST retries.
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"moyasar:" + userId}))`);
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"chat-credit:" + userId}))`);
        const checkoutId=payload.metadata?.checkout_id;
        if(checkoutId && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(checkoutId)) {
          await tx.execute(sql`update account_checkout_attempts set status='settled',invoice_id=${payload.id!}
            where id=${checkoutId}::uuid and user_id=${userId}::uuid and (invoice_id is null or invoice_id=${payload.id!})`);
        }
        const existing = await tx.select({ id: subscriptions.id })
            .from(subscriptions)
            .where(and(eq(subscriptions.provider, provider),
                eq(subscriptions.provider_invoice_id, payload.id!)))
            .limit(1);
        if (existing.length > 0) return true;

        const [erased]=await tx.execute<{status:string}>(sql`select status from account_erasure_requests where user_id=${userId}::uuid and status<>'challenge' and reason is distinct from 'privileged_account'`);
        if(erased && provider==="moyasar") {
            await tx.execute(sql`insert into erased_account_invoices(provider,invoice_id,amount_cents,currency,plan_id,paid_at,needs_reconciliation)
                values(${provider},${payload.id!},${terms.amount},'SAR',${plan.id},now(),true)
                on conflict(provider,invoice_id) do nothing`);
            return false;
        }
        if(erased) return false;
        await tx.execute(sql`select agd_expire_term(${userId}::uuid)`);
        // PostgreSQL clamps month-end dates (e.g. Jan 31 -> Feb 28) in UTC.
        const periodEnd = sql`((greatest(clock_timestamp(), (
            select current_period_end from agd_latest_terms
            where user_id = ${userId}::uuid and (provider = ${provider} or (provider='alrajhi' and ${provider}='moyasar')) and tier = ${plan.tier}
        )) at time zone 'UTC') + interval '1 month') at time zone 'UTC'`;
        const updated = await tx.update(userProfiles)
            .set({
                tier: plan.tier,
                // A new tier starts with its full allowance. Renewals retain this month's usage.
                message_credits_used: sql`case when ${userProfiles.tier} in ('Explorer', 'Free')
                    or (${userProfiles.tier} = 'Business' and ${plan.id} = 'founder_pro')
                    then 0 else ${userProfiles.message_credits_used} end`,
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
            provider,
            provider_invoice_id: payload.id,
            plan_id: plan.id,
            tier: plan.tier,
            status: sandbox ? "test_paid" : "paid",
            amount_cents: terms.amount,
            currency: "SAR",
            created_at: sql`clock_timestamp()`,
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
    // Hosted checkout supplies both a payment id and an invoice_id.
    const params = req.nextUrl.searchParams;
    const id = params.get("invoice_id") ?? params.get("id");
    const verified = id ? await fetchVerifiedInvoice(id) : null;
    const applied = verified ? await applyPaidSubscription(verified) : false;
    const prefix = params.get("locale") === "en" ? "/en" : "";
    const destination = new URL(prefix + "/subscription", process.env.AUTH_URL || req.url);
    const sandbox = process.env.MOYASAR_SECRET_KEY?.trim().startsWith("sk_test_");
    destination.searchParams.set("payment", applied ? (sandbox ? "test_return" : "success") : "pending");
    if (applied && verified?.metadata?.plan_id) destination.searchParams.set("plan", verified.metadata.plan_id);
    return NextResponse.redirect(destination, 303);
}
