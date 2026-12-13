import { TIER_POLICIES } from "@/lib/billing/plans";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { useUserProfile } from "@/contexts/UserProfileContext";

const arabicPlans: Record<string, string> = {
    Free: "مجاني",
    Explorer: "المستكشف",
    Business: "الأعمال",
    "Founder Pro": "المؤسس الاحترافية",
    Enterprise: "المؤسسات",
};

export function PlanSummary({ english }: { english: boolean }) {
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

    return (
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
    );
}
