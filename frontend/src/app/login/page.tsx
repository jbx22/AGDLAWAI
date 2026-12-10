"use client";

import { useState } from "react";
import Link from "next/link";
import { getSession, signIn } from "next-auth/react";
import { GoogleAccountAction, useAccountEntry } from "@/components/google-account-action";
import { SiteLogo } from "@/components/site-logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const copy = {
    ar: {
        title: "تسجيل الدخول",
        active: "دخول",
        alternate: "إنشاء حساب",
        email: "البريد الإلكتروني",
        emailPlaceholder: "أدخل بريدك الإلكتروني",
        password: "كلمة المرور",
        passwordPlaceholder: "أدخل كلمة المرور",
        submit: "تسجيل الدخول",
        loading: "جار تسجيل الدخول...",
        invalid: "البريد الإلكتروني أو كلمة المرور غير صحيحة",
        failed: "تعذر إكمال تسجيل الدخول. تحقق من الاتصال وحاول مجدداً.",
        session: "تعذر حفظ جلسة الدخول. اسمح بملفات تعريف الارتباط لهذا الموقع ثم حاول مجدداً.",
        help: "هل تحتاج إلى مساعدة في الدخول؟",
        notice:
            "AGD LAW AI خدمة تجريبية حالياً. يرجى عدم رفع أو تخزين مستندات حساسة أو سرية أو محمية بامتياز مهني أو تحتوي على بيانات شخصية.",
    },
    en: {
        title: "Sign in",
        active: "Sign in",
        alternate: "Create account",
        email: "Email",
        emailPlaceholder: "Enter your email",
        password: "Password",
        passwordPlaceholder: "Enter your password",
        submit: "Sign in",
        loading: "Signing in...",
        invalid: "Email or password is incorrect",
        failed: "Sign-in could not finish. Check your connection and try again.",
        session: "Your browser could not keep the sign-in session. Allow cookies for this site and try again.",
        help: "Need help signing in?",
        notice:
            "AGD LAW AI is currently a demo service. Please do not upload or store sensitive, confidential, privileged, or personally identifiable documents.",
    },
} as const;

export default function LoginPage() {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const entry = useAccountEntry("login", loading || error !== null);
    const { locale, callbackUrl, alternateHref: signupHref } = entry;

    const dir = locale === "ar" ? "rtl" : "ltr";
    const t = copy[locale];

    const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (loading || !entry.ready) return;
        const fields = new FormData(e.currentTarget);
        const email = String(fields.get("email") ?? "").trim();
        const password = String(fields.get("password") ?? "");
        setLoading(true);
        setError(null);
        try {
            const result = await signIn("credentials", { email, password, redirect: false, redirectTo: callbackUrl });
            if (result?.error === "CredentialsSignin") {
                setError(t.invalid);
            } else if (!result?.ok || result.error) {
                setError(t.failed);
            } else {
                const session = await getSession({ broadcast: false });
                if (session?.user?.id && session.user.email?.toLowerCase() === email.toLowerCase()) {
                    window.location.replace(callbackUrl);
                    return;
                }
                setError(t.session);
            }
        } catch {
            setError(t.failed);
        }
        setLoading(false);
    };

    return (
        <div className="account-entry min-h-dvh flex items-start justify-center px-4 pt-24 md:pt-32 pb-10 relative" dir={dir} lang={locale}>
            <div className="absolute top-4 md:top-8 left-1/2 -translate-x-1/2">
                <SiteLogo size="md" className="md:text-4xl" asLink href={locale === "en" ? "/en" : "/"} />
            </div>
            <div className="w-full max-w-md">
                <div className="bg-white border border-gray-200 rounded-2xl p-5 sm:p-8 mb-4 shadow-sm">
                    <div className="flex justify-between flex-wrap items-center gap-2 mb-6">
                        <h1 className="text-2xl font-bold text-start">{t.title}</h1>
                        <div className="bg-gray-100 p-1 rounded-md flex text-xs font-medium">
                            <span className="text-gray-600 px-3 py-1 bg-white rounded-sm shadow-sm">
                                {t.active}
                            </span>
                            <Link href={signupHref} className="px-3 py-1 text-gray-500 hover:text-gray-900">
                                {t.alternate}
                            </Link>
                        </div>
                    </div>
                    <GoogleAccountAction {...entry} entry="login" disabled={loading} />
                    <form method="post" onSubmit={handleLogin} className="space-y-4">
                        <div className="text-start">
                            <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-2">
                                {t.email}
                            </label>
                            <Input
                                id="email"
                                type="email"
                                name="email"
                                placeholder={t.emailPlaceholder}
                                autoComplete="email"
                                required
                                className="w-full"
                                dir="ltr"
                            />
                        </div>

                        <div className="text-start">
                            <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-2">
                                {t.password}
                            </label>
                            <Input
                                id="password"
                                type="password"
                                name="password"
                                placeholder={t.passwordPlaceholder}
                                autoComplete="current-password"
                                required
                                className="w-full"
                                dir="ltr"
                            />
                        </div>

                        {error && <div role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">
                            <p>{error}</p>
                            <Link href={locale === "en" ? "/en/contact" : "/contact"} className="font-semibold underline">{t.help}</Link>
                        </div>}

                        <Button type="submit" disabled={loading || !entry.ready} className="w-full mt-5 bg-primary hover:bg-primary/90 text-white">
                            {loading ? t.loading : t.submit}
                        </Button>
                    </form>
                </div>
                <p className="text-center text-xs text-gray-500 leading-relaxed px-2">{t.notice}</p>
            </div>
        </div>
    );
}
