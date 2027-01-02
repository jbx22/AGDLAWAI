import { sandboxAccount } from "@/lib/billing/sandbox";
import { NextRequest, NextResponse } from "next/server";
import { optionalAuth } from "@/app/api/auth-helpers";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { getBillingPlan } from "@/lib/billing/plans";

const MOYASAR_INVOICES_URL = "https://api.moyasar.com/v1/invoices";

type MoyasarInvoice = {
    id: string;
    status: string;
    url?: string;
};

function appUrl(req: NextRequest): string {
    return (
        process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
        process.env.AUTH_URL?.replace(/\/$/, "") ||
        req.nextUrl.origin
    );
}

function basicAuth(secretKey: string): string {
    return `Basic ${Buffer.from(`${secretKey}:`).toString("base64")}`;
}

export async function POST(req: NextRequest) {
    const secretKey = process.env.MOYASAR_SECRET_KEY?.trim();
    const form = await req.formData();
    const planId = String(form.get("plan") ?? "");
    const plan = getBillingPlan(planId);
    const locale = String(form.get("locale") ?? "ar") === "en" ? "en" : "ar";
    const baseUrl = appUrl(req);
    const prefix = locale === "en" ? "/en" : "";
    const subscription = new URL(prefix + "/subscription", baseUrl);
    if (plan?.id === planId) subscription.searchParams.set("plan", planId);
    const returnWith = (payment: string) => {
        const url = new URL(subscription);
        url.searchParams.set("payment", payment);
        return NextResponse.redirect(url, 303);
    };
    if (!plan || plan.id !== planId || plan.amountHalalas <= 0) return returnWith("invalid_plan");
    if (!secretKey) return returnWith("moyasar_not_configured");

    const auth = await optionalAuth();
    if (!auth) {
        const login = new URL(prefix + "/login", baseUrl);
        login.searchParams.set("callbackUrl", subscription.pathname + subscription.search);
        return NextResponse.redirect(login, 303);
    }
    const attemptId = await db.transaction(async tx=>{
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"moyasar:" + auth.userId}))`);
        const [profile]=await tx.execute<{active:boolean}>(sql`select account_status='active' and not exists(select 1 from account_erasure_requests r where r.user_id=user_profiles.user_id and r.status<>'challenge' and r.reason is distinct from 'privileged_account') as active from user_profiles where user_id=${auth.userId}::uuid`);
        if(!profile?.active) return null;
        const [transfer]=await tx.execute(sql`select id from subscriptions where user_id=${auth.userId}::uuid and provider='alrajhi' and status='pending'`);
        if(transfer)return null;
        const [attempt]=await tx.execute<{id:string}>(sql`insert into account_checkout_attempts(user_id) values(${auth.userId}::uuid) returning id`);
        return attempt.id;
    });
    if(!attemptId)return returnWith("account_unavailable");
    const description = locale === "en" ? plan.descriptionEn : plan.descriptionAr;

    const success = new URL("/api/billing/moyasar/callback", baseUrl);
    success.searchParams.set("locale", locale);
    const response = await fetch(MOYASAR_INVOICES_URL, {
        method: "POST",
        signal: AbortSignal.timeout(15000),
        headers: {
            Authorization: basicAuth(secretKey),
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            amount: plan.amountHalalas,
            currency: "SAR",
            description,
            callback_url: `${baseUrl}/api/billing/moyasar/callback`,
            success_url: success.href,
            back_url: subscription.href,
            metadata: {
                plan_id: plan.id,
                tier: plan.tier,
                user_id: auth.userId,
                source: "agd-law-ai",
                checkout_id: attemptId,
                ...(sandboxAccount(auth.userId) ? { sandbox_activation: "yes" } : {}),
                ...(plan.id === "founder_pro" ? { monthly_ai_limit: String(plan.monthlyAiRequests) } : {}),
            },
        }),
    }).catch(() => null);
    if (!response?.ok) return returnWith("moyasar_error");
    const invoice: MoyasarInvoice | null = await response.json().catch(() => null);
    if (!invoice?.url || !invoice.id) return returnWith("moyasar_error");
    await db.execute(sql`update account_checkout_attempts set invoice_id=${invoice.id} where id=${attemptId}::uuid`);
    return NextResponse.redirect(invoice.url, 303);
}
