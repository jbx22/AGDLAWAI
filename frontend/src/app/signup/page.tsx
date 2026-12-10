"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { GoogleAccountAction, useAccountEntry } from "@/components/google-account-action";
import { CheckCircle2 } from "lucide-react";
import { SiteLogo } from "@/components/site-logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const copy = {
    ar: {
        title: "إنشاء حساب",
        login: "تسجيل الدخول",
        active: "إنشاء حساب",
        name: "الاسم",
        optional: "اختياري",
        namePlaceholder: "اسمك",
        organisation: "الجهة",
        organisationPlaceholder: "اسم الجهة",
        email: "البريد الإلكتروني",
        emailPlaceholder: "أدخل بريدك الإلكتروني",
        password: "كلمة المرور",
        passwordPlaceholder: "أنشئ كلمة مرور من 10 أحرف على الأقل",
        confirmPassword: "تأكيد كلمة المرور",
        confirmPasswordPlaceholder: "أعد إدخال كلمة المرور",
        submit: "إنشاء الحساب",
        loading: "جار إنشاء الحساب...",
        passwordsMismatch: "كلمتا المرور غير متطابقتين",
        passwordTooShort: "يجب أن تتكون كلمة المرور من 10 أحرف على الأقل",
        failed: "حدث خطأ أثناء إنشاء الحساب",
        successTitle: "تم إنشاء الحساب",
        successBody: "سجّل الدخول ببريدك الإلكتروني وكلمة المرور للمتابعة.",
        termsStart: "بإنشاء الحساب فإنك توافق على",
        terms: "شروط الاستخدام",
        and: "و",
        privacy: "سياسة الخصوصية",
        notice:
            "AGD LAW AI خدمة تجريبية حالياً. يرجى عدم رفع أو تخزين مستندات حساسة أو سرية أو محمية بامتياز مهني أو تحتوي على بيانات شخصية.",
    },
    en: {
        title: "Create account",
        login: "Sign in",
        active: "Create account",
        name: "Name",
        optional: "optional",
        namePlaceholder: "Your name",
        organisation: "Organization",
        organisationPlaceholder: "Organization name",
        email: "Email",
        emailPlaceholder: "Enter your email",
        password: "Password",
        passwordPlaceholder: "Create a password, at least 10 characters",
        confirmPassword: "Confirm password",
        confirmPasswordPlaceholder: "Re-enter your password",
        submit: "Create account",
        loading: "Creating account...",
        passwordsMismatch: "Passwords do not match",
        passwordTooShort: "Password must be at least 10 characters",
        failed: "Something went wrong while creating the account",
        successTitle: "Account created",
        successBody: "Sign in with your email and password to continue.",
        termsStart: "By creating an account, you agree to the",
        terms: "Terms of Use",
        and: "and",
        privacy: "Privacy Policy",
        notice:
            "AGD LAW AI is currently a demo service. Please do not upload or store sensitive, confidential, privileged, or personally identifiable documents.",
    },
} as const;

export default function SignupPage() {
    const router = useRouter();
    const entry = useAccountEntry("signup");
    const { locale, callbackUrl, alternateHref: loginHref } = entry;
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [name, setName] = useState("");
    const [organisation, setOrganisation] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);

    const dir = locale === "ar" ? "rtl" : "ltr";
    const t = copy[locale];

    const handleSignup = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        if (password !== confirmPassword) {
            setError(t.passwordsMismatch);
            setLoading(false);
            return;
        }

        if (password.length < 10) {
            setError(t.passwordTooShort);
            setLoading(false);
            return;
        }

        try {
            const res = await fetch("/api/auth/signup", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    email,
                    password,
                    name: name.trim() || undefined,
                    organisation: organisation.trim() || undefined,
                }),
            });

            if (!res.ok) {
                const data = await res.json();
                throw new Error(data?.detail || t.failed);
            }

            const result = await signIn("credentials", { email, password, redirect: false, redirectTo: callbackUrl })
                .catch(() => undefined);
            if (result?.ok && !result.error) {
                router.replace(callbackUrl);
            } else {
                setSuccess(true);
            }
        } catch (error: unknown) {
            setError(error instanceof Error ? error.message : t.failed);
        } finally {
            setLoading(false);
        }
    };

    if (success) {
        return (
            <div className="account-entry min-h-dvh flex items-start justify-center px-4 pt-24 md:pt-32 pb-10 relative" dir={dir} lang={locale}>
                <div className="absolute top-4 md:top-8 left-1/2 -translate-x-1/2">
                    <SiteLogo size="md" className="md:text-4xl" asLink href={locale === "en" ? "/en" : "/"} />
                </div>
                <div className="w-full max-w-md">
                    <div className="bg-white border border-gray-200 rounded-2xl p-10 text-center shadow-sm">
                        <div className="mx-auto w-12 h-12 bg-green-50 rounded-full flex items-center justify-center mb-6">
                            <CheckCircle2 className="h-6 w-6 text-green-600" />
                        </div>
                        <h2 className="text-2xl font-semibold text-gray-900 mb-3">{t.successTitle}</h2>
                        <p className="text-gray-600 leading-relaxed">{t.successBody}</p>
                        <Link href={loginHref} className="mt-4 inline-block underline">{t.login}</Link>
                    </div>
                </div>
            </div>
        );
    }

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
                            <Link href={loginHref} className="px-3 py-1 text-gray-500 hover:text-gray-900">
                                {t.login}
                            </Link>
                            <span className="px-3 py-1 bg-white rounded-sm shadow-sm text-gray-900">{t.active}</span>
                        </div>
                    </div>

                    <GoogleAccountAction {...entry} entry="signup" disabled={loading} />
                    <form onSubmit={handleSignup} className="space-y-4">
                        <div className="text-start">
                            <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-2">
                                {t.name} <span className="text-gray-400 font-normal">({t.optional})</span>
                            </label>
                            <Input id="name" type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={t.namePlaceholder} className="w-full" />
                        </div>

                        <div className="text-start">
                            <label htmlFor="organisation" className="block text-sm font-medium text-gray-700 mb-2">
                                {t.organisation} <span className="text-gray-400 font-normal">({t.optional})</span>
                            </label>
                            <Input id="organisation" type="text" value={organisation} onChange={(e) => setOrganisation(e.target.value)} placeholder={t.organisationPlaceholder} className="w-full" />
                        </div>

                        <div className="text-start">
                            <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-2">
                                {t.email}
                            </label>
                            <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t.emailPlaceholder} autoComplete="email" required className="w-full" dir="ltr" />
                        </div>

                        <div className="text-start">
                            <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-2">
                                {t.password}
                            </label>
                            <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t.passwordPlaceholder} autoComplete="new-password" required className="w-full" dir="ltr" />
                        </div>

                        <div className="text-start">
                            <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700 mb-2">
                                {t.confirmPassword}
                            </label>
                            <Input id="confirmPassword" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder={t.confirmPasswordPlaceholder} autoComplete="new-password" required className="w-full" dir="ltr" />
                        </div>

                        {error && <div role="alert" className="text-red-600 text-sm bg-red-50 p-3 rounded">{error}</div>}

                        <Button type="submit" disabled={loading} className="w-full bg-primary hover:bg-primary/90 text-white">
                            {loading ? t.loading : t.submit}
                        </Button>
                    </form>

                    <div className="mt-4 text-center text-xs text-gray-500">
                        {t.termsStart}{" "}
                        <Link href={locale === "en" ? "/en/terms" : "/terms"} className="text-blue-600 hover:underline">
                            {t.terms}
                        </Link>{" "}
                        {t.and}{" "}
                        <Link href={locale === "en" ? "/en/privacy" : "/privacy"} className="text-blue-600 hover:underline">
                            {t.privacy}
                        </Link>
                    </div>
                </div>
                <p className="text-center text-xs text-gray-500 leading-relaxed px-2">{t.notice}</p>
            </div>
        </div>
    );
}
