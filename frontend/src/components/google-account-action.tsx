"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getProviders, signIn, useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { accountReturnPath } from "@/lib/accountReturnPath";

type Locale = "ar" | "en";
type Entry = "login" | "signup";

const formKey = "agd.google.form";
const labels = {
    ar: {
        login: "تسجيل الدخول باستخدام Google",
        signup: "إنشاء حساب باستخدام Google",
        pending: "جارٍ فتح Google…",
        alternative: "أو",
        linked: "هذا البريد مرتبط بطريقة دخول أخرى. استخدم طريقة الدخول الأصلية.",
        denied: "تعذّر إكمال تسجيل الدخول بحساب Google هذا. اختر حساباً آخر أو استخدم بريدك الإلكتروني.",
        failed: "لم يكتمل تسجيل الدخول باستخدام Google. حاول مجدداً أو استخدم بريدك الإلكتروني.",
    },
    en: {
        login: "Sign in with Google",
        signup: "Sign up with Google",
        pending: "Opening Google…",
        alternative: "or",
        linked: "This email already uses another sign-in method. Sign in the way you originally used.",
        denied: "This Google account could not sign in. Choose another account or use your email.",
        failed: "Google sign-in did not finish. Try again or use your email.",
    },
} as const;

/** Auth.js sends OAuth errors to /login. Restore the initiating language, form and return link. */
export function useAccountEntry(entry: Entry, submitting = false) {
    const router = useRouter();
    const pathname = usePathname();
    const { status } = useSession();
    const [query, setQuery] = useState<URLSearchParams | null>(null);
    const [destination, setDestination] = useState<string | null>(null);

    useEffect(() => {
        let params = new URLSearchParams(window.location.search);
        const error = params.get("error");
        try {
            const previous = error ? sessionStorage.getItem(formKey) : null;
            sessionStorage.removeItem(formKey);
            if (previous && error) {
                const form = new URL(previous, window.location.origin);
                if (form.origin === window.location.origin && /^\/(?:en\/)?(?:login|signup)$/.test(form.pathname)) {
                    form.searchParams.set("error", error);
                    params = form.searchParams;
                    if (form.pathname + form.search !== window.location.pathname + window.location.search) {
                        if (form.pathname === window.location.pathname) {
                            window.history.replaceState(window.history.state, "", form.pathname + form.search);
                        } else {
                            router.replace(form.pathname + form.search);
                        }
                    }
                }
            }
        } catch { /* Storage can be disabled by the browser. */ }
        setQuery(params);
        setDestination(accountReturnPath(params.get("callbackUrl"), window.location.origin));
    }, [pathname, router]);

    const callbackUrl = destination ?? "/assistant";
    useEffect(() => {
        if (query && !submitting && status === "authenticated") window.location.replace(callbackUrl);
    }, [query, status, callbackUrl, submitting]);

    const locale: Locale = pathname?.startsWith("/en/") || query?.get("lang") === "en" ? "en" : "ar";
    const prefix = locale === "en" ? "/en" : "";
    const suffix = destination ? "?" + new URLSearchParams({callbackUrl: destination}) : "";
    return {
        locale,
        callbackUrl,
        ready: query !== null,
        formHref: prefix + "/" + entry + suffix,
        alternateHref: prefix + (entry === "login" ? "/signup" : "/login") + suffix,
        oauthError: query?.get("error") ?? null,
    };
}

export function GoogleAccountAction({ locale, entry, callbackUrl, formHref, oauthError, disabled }: {
    locale: Locale; entry: Entry; callbackUrl: string; formHref: string; oauthError: string | null; disabled: boolean;
}) {
    const [available, setAvailable] = useState(false);
    const [opening, setOpening] = useState(false);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        let mounted = true;
        void getProviders()
            .then(providers => { if (mounted) setAvailable(Boolean(providers?.google)); })
            .catch(() => { if (mounted) setAvailable(false); });
        const reset = () => setOpening(false);
        window.addEventListener("pageshow", reset);
        return () => { mounted = false; window.removeEventListener("pageshow", reset); };
    }, []);
    const t = labels[locale];
    const message = oauthError === "OAuthAccountNotLinked" ? t.linked
        : oauthError === "AccessDenied" ? t.denied : oauthError || failed ? t.failed : null;

    async function openGoogle() {
        setOpening(true);
        setFailed(false);
        try { sessionStorage.setItem(formKey, formHref); } catch { /* Optional return context. */ }
        try {
            await signIn("google", { redirectTo: callbackUrl });
        } catch {
            setOpening(false);
            setFailed(true);
        }
    }

    return <>
        {message && <p role="alert" className="mb-4 rounded bg-red-50 p-3 text-sm text-red-700">{message}</p>}
        {available && <>
            <Button type="button" variant="outline" onClick={openGoogle} disabled={disabled || opening}
                className="min-h-11 w-full gap-2.5 border-[#747775] bg-white px-3 text-[#1f1f1f] hover:bg-gray-50">
                <img alt="" width="20" height="20" src="/google-g.png" />
                {opening ? t.pending : t[entry]}
            </Button>
            <div className="my-4 flex items-center gap-3 text-xs text-gray-500" aria-hidden="true">
                <span className="h-px flex-1 bg-gray-200" />{t.alternative}<span className="h-px flex-1 bg-gray-200" />
            </div>
        </>}
    </>;
}
