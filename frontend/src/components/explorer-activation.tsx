"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useUserProfile } from "@/contexts/UserProfileContext";
import { BILLING_PLANS } from "@/lib/billing/plans";

export function ExplorerActivation({ english = false, enabled, inWorkspace = false }: {
    english?: boolean; enabled?: boolean; inWorkspace?: boolean;
}) {
    const { user } = useAuth();
    const { profile, reloadProfile } = useUserProfile();
    const [available, setAvailable] = useState(false);
    const [code, setCode] = useState("");
    const [sent, setSent] = useState(false);
    const [busy, setBusy] = useState(false);
    const [completed, setCompleted] = useState<"activated" | "verified">();
    const [error, setError] = useState("");
    const verifyOnly = profile?.tier === "Explorer" && profile.emailVerified === false;
    const limit = BILLING_PLANS.explorer.monthlyAiRequests;

    useEffect(() => {
        if (enabled !== undefined) return;
        const abort = new AbortController();
        fetch("/api/billing/trial", { cache: "no-store", signal: abort.signal })
            .then(r => r.json()).then(data => { if (!abort.signal.aborted) setAvailable(data.enabled === true); })
            .catch(() => {});
        return () => abort.abort();
    }, [enabled]);

    async function submit(action: "send" | "verify") {
        setBusy(true);
        setError("");
        try {
            const response = await fetch("/api/billing/trial", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify(action === "send" ? { action } : { action, code }),
            });
            if (response.status === 429) {
                setSent(true);
                setError(english ? "Use the last code or wait one minute to resend." : "استخدم آخر رمز أو انتظر دقيقة لإعادة الإرسال.");
            } else if (response.status === 400 && action === "verify") {
                setError(english ? "Check the six-digit code or request a new one." : "تحقّق من الرمز المكوّن من ستة أرقام أو اطلب رمزاً جديداً.");
            } else if (!response.ok) {
                throw new Error();
            } else if (action === "send") {
                setSent(true);
            } else {
                setCode("");
                setCompleted(verifyOnly ? "verified" : "activated");
                await reloadProfile();
            }
        } catch {
            setError(english ? "Couldn’t complete verification. Please try again." : "تعذّر إكمال التحقق. حاول مرة أخرى.");
        } finally {
            setBusy(false);
        }
    }

    if (!user || !(enabled ?? available) || profile?.accountStatus !== "active" ||
        (!completed && profile.tier !== "Free" && !verifyOnly)) return null;
    const mailboxOnly = verifyOnly || completed === "verified";
    return <section id="explorer-trial" lang={english ? "en" : "ar"} dir={english ? "ltr" : "rtl"}
        className="my-3 rounded-xl border bg-white p-4 sm:p-5">
        <h2 className="text-lg font-bold">{mailboxOnly ? (english ? "Verify your email" : "تحقّق من بريدك الإلكتروني") : (english ? "Free Explorer plan" : "باقة المستكشف المجانية")}</h2>
        {completed ? <>
            <p role="status" className="mt-2">{mailboxOnly ? (english ? "Your email is verified. Your plan and usage are unchanged." : "تم التحقق من بريدك. لم تتغير باقتك أو استخدامك.") : english ? `Your email is verified. You have ${limit} AI requests each month.` : `تم التحقق من بريدك وتفعيل باقتك. رصيدك الشهري من طلبات الذكاء الاصطناعي (${limit}).`}</p>
            {!inWorkspace && <Link className="action-primary mt-3" href="/assistant">{english ? "Open workspace" : "افتح مساحة العمل"}</Link>}
        </> : <>
            <p className="mt-2 text-sm">{mailboxOnly ? (english ? "Verify your email to open documents shared with you by email and set contract reminders." : "تحقّق من بريدك لفتح المستندات المشاركة معك عبر البريد وإعداد تذكيرات العقود.") : english ? `Verify your email to use ${limit} AI requests each month.` : `تحقّق من بريدك للحصول على رصيد شهري من طلبات الذكاء الاصطناعي (${limit}).`} <bdi>{user.email}</bdi></p>
            {sent && <form onSubmit={e => { e.preventDefault(); void submit("verify"); }} className="mt-3 flex flex-wrap items-end gap-2">
                <label className="grid gap-1 text-sm">{english ? "Six-digit email code" : "رمز التحقق من ستة أرقام"}
                    <input dir="ltr" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={6} value={code}
                        onChange={e => setCode(e.target.value.replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632)))}
                        className="min-h-12 w-36 rounded-lg border px-3" /></label>
                <button type="submit" disabled={busy || !/^\d{6}$/.test(code)} className="action-primary disabled:opacity-50">{mailboxOnly ? (english ? "Verify email" : "تحقّق من البريد") : (english ? "Activate Explorer" : "فعّل باقة المستكشف")}</button>
            </form>}
            <button type="button" disabled={busy} className="action-outline mt-3 disabled:opacity-50" onClick={() => void submit("send")}>
                {sent ? (english ? "Resend code" : "أعد إرسال الرمز") : (english ? "Send verification code" : "أرسل رمز التحقق")}
            </button>
            {sent && <p role="status" className="mt-2 text-sm">{english ? "Check your inbox. The code expires in 10 minutes." : "تحقّق من صندوق البريد. تنتهي صلاحية الرمز خلال 10 دقائق."}</p>}
            {error && <p role="alert" className="mt-2 text-sm">{error}</p>}
        </>}
    </section>;
}
