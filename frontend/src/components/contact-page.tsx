"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle, Send } from "lucide-react";
import { SiteLogo } from "@/components/site-logo";

type Locale = "ar" | "en";

const content = {
    ar: {
        dir: "rtl",
        homeHref: "/",
        switchHref: "/en/contact",
        switchLabel: "English",
        switchFlag: "EN",
        title: "تواصل معنا",
        intro:
            "أرسل طلبك بخصوص تحليل عقد، صياغة اتفاقية، أتمتة سير عمل قانوني، أو استخدام AGD LAW AI للعقود الخليجية والأمريكية والأوروبية.",
        name: "الاسم الكامل",
        email: "البريد الإلكتروني",
        phone: "رقم الجوال",
        country: "الدولة",
        topic: "موضوع الطلب",
        message: "تفاصيل الطلب",
        placeholder:
            "اكتب ما تحتاجه: تحليل عقد، صياغة اتفاقية، مراجعة مخاطر، مساحة عمل قانونية ذكية، أو طلب مؤسسي...",
        submit: "إرسال الطلب",
        sending: "جار الإرسال...",
        successTitle: "تم استلام طلبك",
        successBody: "سنتواصل معك قريباً عبر البريد الإلكتروني أو رقم الجوال المسجل.",
        back: "العودة للرئيسية",
        error: "تعذر إرسال الطلب الآن. حاول مرة أخرى.",
        topics: [
            "تحليل عقد",
            "صياغة اتفاقية",
            "مراجعة مخاطر",
            "أتمتة سير عمل قانوني",
            "استفسار مؤسسي",
            "الفوترة والفواتير",
            "الخصوصية",
            "أخرى",
        ],
    },
    en: {
        dir: "ltr",
        homeHref: "/en",
        switchHref: "/contact",
        switchLabel: "العربية",
        switchFlag: "AR",
        title: "Contact us",
        intro:
            "Fill out the form and we will review your request about contract analysis, AI-powered drafting, legal workflow automation, or GCC, US, and European business agreements.",
        name: "Full name",
        email: "Email address",
        phone: "Phone number",
        country: "Country",
        topic: "Request topic",
        message: "Request details",
        placeholder:
            "Tell us what you need: contract analysis, agreement drafting, risk review, AI legal workspace setup, or enterprise support...",
        submit: "Send request",
        sending: "Sending...",
        successTitle: "Request received",
        successBody: "We will contact you soon by email or phone.",
        back: "Back to home",
        error: "Could not send the request right now. Please try again.",
        topics: [
            "Agreement drafting",
            "Contract analysis",
            "Risk review",
            "Legal workflow automation",
            "Enterprise inquiry",
            "Billing and invoices",
            "Privacy",
            "Other",
        ],
    },
} satisfies Record<Locale, Record<string, unknown>>;

export function ContactPage({ locale = "ar" }: { locale?: Locale }) {
    const t = content[locale];
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isSubmitted, setIsSubmitted] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [topic, setTopic] = useState(t.topics[0]);
    useEffect(() => {
        const requested = new URLSearchParams(window.location.search).get("topic");
        const index = requested === "billing" ? 5 : requested === "privacy" ? 6 : requested === "enterprise" ? 4 : 0;
        setTopic(t.topics[index]);
    }, [t]);

    async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError(null);
        setIsSubmitting(true);

        const form = event.currentTarget;
        const payload = Object.fromEntries(new FormData(form).entries());

        try {
            const response = await fetch("/api/contact", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...payload, locale }),
            });

            if (!response.ok) {
                throw new Error("Contact request failed");
            }

            form.reset();
            setIsSubmitted(true);
        } catch (err) {
            console.error(err);
            setError(t.error as string);
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <main className="public-page min-h-screen bg-[#f6f7f0] text-[#173e33]" dir={t.dir as string}>
            <header className="border-b border-[#d3dfd2] bg-[#fbfaf5]/95">
                <div className="public-bar mx-auto max-w-6xl flex-wrap">
                    <SiteLogo asLink size="sm" href={t.homeHref} />
                    <div className="ms-auto flex flex-wrap items-center gap-2">
                        <Link
                            href={t.switchHref as string}
                            className="inline-flex items-center gap-2 rounded-md border border-[#c1d2c2] bg-white px-3 py-2 text-sm font-semibold text-[#224d3e] transition hover:bg-[#e8f0e6]"
                        >

                            <span>{t.switchLabel as string}</span>
                        </Link>
                        <Link
                            href={t.homeHref as string}
                            className="inline-flex items-center rounded-md bg-[#224d3e] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#173a2f]"
                        >
                            {t.back as string}
                        </Link>
                    </div>
                </div>
            </header>

            <section className="inquiry-layout mx-auto grid max-w-6xl grid-cols-1 gap-8 px-5 py-12 md:grid-cols-[0.85fr_1.15fr] md:px-8 md:py-16">
                <div>
                    <p className="text-sm font-bold text-[#476647]">AGD LAW AI</p>
                    <h1 className="mt-3 text-4xl font-extrabold text-[#173e33] md:text-5xl">
                        {t.title as string}
                    </h1>
                    <p className="mt-5 text-lg leading-9 text-[#485a51]">{t.intro as string}</p>
                    <a className="mt-3 inline-flex min-h-11 items-center font-bold underline" href="mailto:contact@agdlawai.com" dir="ltr">contact@agdlawai.com</a>
                </div>

                <div className="min-w-0 rounded-2xl border border-[#d3dfd2] bg-white p-4 shadow-sm sm:p-6 md:p-8">
                    {isSubmitted ? (
                        <div className="flex min-h-[420px] flex-col items-center justify-center text-center">
                            <CheckCircle className="h-14 w-14 text-[#2e7d63]" aria-hidden="true" />
                            <h2 className="mt-5 text-2xl font-extrabold">{t.successTitle as string}</h2>
                            <p className="mt-3 max-w-md leading-8 text-[#485a51]">{t.successBody as string}</p>
                            <Link
                                href={t.homeHref as string}
                                className="mt-7 inline-flex rounded-md bg-[#224d3e] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#173a2f]"
                            >
                                {t.back as string}
                            </Link>
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit} className="grid gap-5">
                            <div className="grid gap-5 md:grid-cols-2">
                                <label className="grid gap-2 text-sm font-semibold text-[#343640]">
                                    {t.name as string}
                                    <input
                                        name="name"
                                        required
                                        className="rounded-md border border-[#a9bbaf] px-4 py-3 text-base outline-none transition focus:border-[#bfdaba] focus:ring-2 focus:ring-[#c6dec7]"
                                    />
                                </label>
                                <label className="grid gap-2 text-sm font-semibold text-[#343640]">
                                    {t.email as string}
                                    <input
                                        name="email"
                                        type="email"
                                        required
                                        className="rounded-md border border-[#a9bbaf] px-4 py-3 text-base outline-none transition focus:border-[#bfdaba] focus:ring-2 focus:ring-[#c6dec7]"
                                    />
                                </label>
                            </div>

                            <div className="grid gap-5 md:grid-cols-2">
                                <label className="grid gap-2 text-sm font-semibold text-[#343640]">
                                    {t.phone as string}
                                    <input
                                        name="phone"
                                        type="tel"
                                        className="rounded-md border border-[#a9bbaf] px-4 py-3 text-base outline-none transition focus:border-[#bfdaba] focus:ring-2 focus:ring-[#c6dec7]"
                                    />
                                </label>
                                <label className="grid gap-2 text-sm font-semibold text-[#343640]">
                                    {t.country as string}
                                    <input
                                        name="country"
                                        className="rounded-md border border-[#a9bbaf] px-4 py-3 text-base outline-none transition focus:border-[#bfdaba] focus:ring-2 focus:ring-[#c6dec7]"
                                    />
                                </label>
                            </div>

                            <label className="grid gap-2 text-sm font-semibold text-[#343640]">
                                {t.topic as string}
                                <select
                                    name="topic"
                                    value={topic}
                                    onChange={event => setTopic(event.target.value)}
                                    required
                                    className="rounded-md border border-[#a9bbaf] bg-white px-4 py-3 text-base outline-none transition focus:border-[#bfdaba] focus:ring-2 focus:ring-[#c6dec7]"
                                >
                                    {(t.topics as string[]).map((topic) => (
                                        <option key={topic} value={topic}>
                                            {topic}
                                        </option>
                                    ))}
                                </select>
                            </label>

                            <label className="grid gap-2 text-sm font-semibold text-[#343640]">
                                {t.message as string}
                                <textarea
                                    name="message"
                                    maxLength={12000}
                                    rows={7}
                                    required
                                    placeholder={t.placeholder as string}
                                    className="resize-none rounded-md border border-[#a9bbaf] px-4 py-3 text-base leading-8 outline-none transition focus:border-[#bfdaba] focus:ring-2 focus:ring-[#c6dec7]"
                                />
                            </label>

                            {error && (
                                <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                                    {error}
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={isSubmitting}
                                className="inline-flex items-center justify-center gap-2 rounded-md bg-[#bfdaba] px-5 py-3 text-sm font-bold text-[#173e33] transition hover:bg-[#a9cea8] disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {isSubmitting ? (
                                    <span>{t.sending as string}</span>
                                ) : (
                                    <>
                                        <Send size={16} aria-hidden="true" />
                                        <span>{t.submit as string}</span>
                                    </>
                                )}
                            </button>
                        </form>
                    )}
                </div>
            </section>
        </main>
    );
}
