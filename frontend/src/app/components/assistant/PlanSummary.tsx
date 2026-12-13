import { TIER_POLICIES } from "@/lib/billing/plans";
import { useChatHistoryContext } from "@/app/contexts/ChatHistoryContext";
import Link from "next/link";
import { renewalPath, termDate } from "@/lib/billing/renewal";
import { useEffect, useRef, useState } from "react";
import { useUserProfile } from "@/contexts/UserProfileContext";

const arabicPlans: Record<string, string> = {
    Free: "مجاني",
    Explorer: "المستكشف",
    Business: "الأعمال",
    "Founder Pro": "المؤسس الاحترافية",
    Enterprise: "المؤسسات",
};

export function PlanSummary({ noticeOnly = false }: { noticeOnly?: boolean }) {
    const { english } = useChatHistoryContext();
    const { profile, reloadProfile } = useUserProfile();
    const returning = useRef(Boolean(profile));
    const resetDate = profile?.creditsResetDate;

    useEffect(() => {
        // A return from a chat can reuse the profile loaded before the request.
        if (returning.current) {
            returning.current = false;
            void reloadProfile();
        }
        function refresh() {
            if (document.visibilityState === "visible") void reloadProfile();
        }
        document.addEventListener("visibilitychange", refresh);
        return () => document.removeEventListener("visibilitychange", refresh);
    }, [reloadProfile]);

    useEffect(() => {
        if (!resetDate) return;
        const reset = Date.parse(resetDate);
        if (reset <= Date.now()) return;
        let timer: number;
        function schedule() {
            const delay = reset - Date.now();
            // Recheck long waits in chunks within the browser timer limit.
            if (delay > 0) timer = window.setTimeout(schedule, Math.min(delay + 1000, 2147483647));
            else void reloadProfile();
        }
        schedule();
        return () => window.clearTimeout(timer);
    }, [resetDate, reloadProfile]);

    const end = Date.parse(profile?.subscriptionEnd ?? "");
    const [now, setNow] = useState(Date.now);
    useEffect(() => {
        if (!Number.isFinite(end)) return;
        const day = 86400000;
        const next = [end - 7 * day, end - day, end].find(time => time > now);
        if (!next) return;
        const timer = window.setTimeout(() => setNow(Date.now()), Math.min(next - Date.now() + 100, 2147483647));
        return () => window.clearTimeout(timer);
    }, [end, now]);

    if (!profile) return null;
    const { tier, creditsRemaining, monthlyAiLimit, creditsResetDate } = profile;
    const plan = english ? tier : arabicPlans[tier] ?? tier;
    const date = new Date(creditsResetDate).toLocaleDateString(english ? "en-GB" : "ar-SA", {
        timeZone: "Asia/Riyadh", calendar: "gregory", numberingSystem: "latn",
        day: "numeric", month: "short", year: "numeric",
    });
    const remaining = monthlyAiLimit === TIER_POLICIES.Enterprise.monthlyAiRequests
        ? (english ? "Unlimited" : "غير محدود")
        : monthlyAiLimit === 0 ? "0"
        : english ? `${creditsRemaining} of ${monthlyAiLimit}` : `${creditsRemaining} من ${monthlyAiLimit}`;

    const exhausted = monthlyAiLimit > 0 && creditsRemaining === 0;
    const notice = exhausted && (
        <aside id="request-limit" tabIndex={-1} role="status" lang={english ? "en" : "ar"} dir={english ? "ltr" : "rtl"}
            className="my-2 flex flex-col gap-2 rounded-xl border bg-peach p-3 text-start text-sm text-forest sm:flex-row sm:items-center sm:justify-between">
            <div>
                <p className="font-bold">{english ? "You’ve used all your monthly AI requests." : "استخدمت جميع طلبات الذكاء الاصطناعي لهذا الشهر."}</p>
                <p className="mt-1">{english ? "Your requests reset on " : "يتجدّد رصيدك في "}<time dateTime={creditsResetDate}>{date}</time>.</p>
            </div>
            <Link className="action-primary shrink-0" href={english ? "/en/subscription" : "/subscription"}>
                {english ? "Upgrade plan" : "ترقية الباقة"}
            </Link>
        </aside>
    );
    const expired = tier === "Explorer" && profile.expiredTier;
    const href = renewalPath(expired || tier, english);
    const left = end - now;
    const renewal = href && expired ? (
        <aside id="expiration-notice" role="status" lang={english ? "en" : "ar"} dir={english ? "ltr" : "rtl"}
            className="my-2 flex flex-col gap-2 rounded-xl border bg-lilac p-3 text-start text-sm text-forest sm:flex-row sm:items-center sm:justify-between">
            <div>
                <p className="font-bold">{english ? `Your ${expired} subscription expired` : `انتهى اشتراكك في باقة ${arabicPlans[expired]}`}</p>
                <p className="mt-1">{english
                    ? "You’re back on free Explorer with 2 AI requests per month."
                    : "عدت إلى باقة المستكشف المجانية التي تشمل طلبين للذكاء الاصطناعي شهرياً."}</p>
            </div>
            <Link className="action-primary shrink-0" href={href}>{english ? "Renew" : "تجديد الاشتراك"}</Link>
        </aside>
    ) : href && left > 0 && left <= 7 * 86400000 && (
        <aside id="renewal-reminder" role="status" lang={english ? "en" : "ar"} dir={english ? "ltr" : "rtl"}
            className={`my-2 flex flex-col gap-2 rounded-xl border p-3 text-start text-sm text-forest sm:flex-row sm:items-center sm:justify-between ${left <= 86400000 ? "bg-peach" : "bg-lilac"}`}>
            <div>
                <p className="font-bold">{left <= 86400000
                    ? (english ? `${plan} ends within 24 hours` : `تنتهي باقة ${plan} خلال 24 ساعة`)
                    : (english ? `${plan} expires soon` : `تنتهي باقة ${plan} قريباً`)}</p>
                <p className="mt-1"><time dateTime={new Date(end).toISOString()}>{termDate(new Date(end), english)}</time>
                    {english ? " (Riyadh time)" : " بتوقيت الرياض"}</p>
            </div>
            <Link className="action-primary shrink-0" href={href}>{english ? "Renew" : "تجديد الاشتراك"}</Link>
        </aside>
    );
    if (noticeOnly) return <>{renewal}{notice}</>;
    return (
        <>
        <dl lang={english ? "en" : "ar"} aria-label={english ? "Subscription" : "الاشتراك"}
            className="mt-3 grid grid-cols-[1fr_1.2fr_1.1fr] items-center rounded-xl border bg-secondary px-1 py-3 text-center text-forest sm:px-4">
            <div className="px-1">
                <dt className="text-xs text-slate-600">{english ? "Current plan" : "الباقة الحالية"}</dt>
                <dd className="mt-1 text-sm font-bold">
                    <Link className="relative underline underline-offset-4 before:absolute before:-inset-3"
                        href={english ? "/en/subscription" : "/subscription"}>{plan}</Link>
                </dd>
            </div>
            <div className="border-x border-forest/15 px-1">
                <dt className="text-xs text-slate-600">{english ? "Monthly AI requests left" : "طلبات الذكاء الاصطناعي المتبقية شهرياً"}</dt>
                <dd aria-live="polite" className="mt-1 text-sm font-bold tabular-nums">{remaining}</dd>
            </div>
            <div className="px-1">
                <dt className="text-xs text-slate-600">{english ? "Next reset" : "تجدّد الرصيد"}</dt>
                <dd className="mt-1 text-sm font-bold"><time dateTime={creditsResetDate}>{date}</time></dd>
            </div>
        </dl>
        {renewal}
        {notice}
        </>
    );
}
