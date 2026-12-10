"use client";

import { useState, useEffect } from "react";
import { Send, CheckCircle } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { SiteLogo } from "@/components/site-logo";
import { useAuth } from "@/contexts/AuthContext";

type FeedbackType = "bug" | "feature" | "question" | "other";

export default function SupportPage() {
    const router = useRouter();
    const pathname = usePathname();
    const { user, isAuthenticated, authLoading } = useAuth();

    const [queryEnglish, setQueryEnglish] = useState(false);
    useEffect(() => { setQueryEnglish(new URLSearchParams(window.location.search).get("lang") === "en"); }, []);
    const english = pathname?.startsWith("/en/") || queryEnglish;
    const dir = english ? "ltr" : "rtl";
    const home = english ? "/en" : "/";
    const brand = <SiteLogo asLink size="sm" href={home} />;

    useEffect(() => {
        if (!authLoading && !isAuthenticated) {
            router.replace((english ? "/en/login" : "/login") + "?callbackUrl=" + encodeURIComponent(english ? "/en/support" : "/support"));
        }
    }, [authLoading, isAuthenticated, english, router]);
    const [feedbackType, setFeedbackType] = useState<FeedbackType>("question");
    const [subject, setSubject] = useState("");
    const [message, setMessage] = useState("");
    const [link, setLink] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isSubmitted, setIsSubmitted] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const feedbackTypes: {
        value: FeedbackType;
        label: string;
        description: string;
    }[] = [
        {
            value: "bug",
            label: english ? "Report a problem" : "بلاغ عن مشكلة",
            description: english ? "Tell us what went wrong" : "أبلغنا عن شيء لا يعمل كما يجب",
        },
        {
            value: "feature",
            label: english ? "Suggest a feature" : "اقتراح ميزة",
            description: english ? "Share an idea for an improvement" : "اقترح ميزة جديدة أو تحسيناً",
        },
        {
            value: "question",
            label: english ? "Ask a question" : "سؤال",
            description: english ? "Get help using AGD Law AI" : "اسأل عن استخدام منصة AGD LAW AI",
        },
        {
            value: "other",
            label: english ? "Other" : "أخرى",
            description: english ? "Send general feedback" : "ملاحظات عامة أو استفسارات أخرى",
        },
    ];

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setIsSubmitting(true);

        try {
            const response = await fetch("/api/support", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    type: feedbackType,
                    subject,
                    message,
                    email: user?.email,
                    link,
                }),
            });

            if (!response.ok) {
                throw new Error("Failed to submit support request");
            }

            setIsSubmitted(true);
        } catch (err) {
            console.error("Error submitting support request:", err);
            setError(english ? "Your request could not be sent. Please try again." : "تعذر إرسال طلبك. يرجى المحاولة مرة أخرى.");
        } finally {
            setIsSubmitting(false);
        }
    };

    if (isSubmitted) {
        return (
            <div className="min-h-dvh flex items-center justify-center bg-paper p-4" dir={dir} lang={english ? "en" : "ar"}>
                <div className="max-w-md w-full border bg-white rounded-xl p-6 text-center">
                    <div className="mb-5 flex justify-center">{brand}</div>
                    <div className="flex justify-center mb-4">
                        <div className="h-16 w-16 bg-green-100 rounded-full flex items-center justify-center">
                            <CheckCircle className="h-8 w-8 text-green-600" />
                        </div>
                    </div>
                    <h2 className="text-2xl font-semibold text-gray-900 mb-2">
                        {english ? "Your request has been received." : "شكراً لك، تم استلام طلبك."}
                    </h2>
                    <p className="text-gray-600 mb-6">
                        {english ? "Our team will reply by email." : "سنتواصل معك قريباً عبر البريد الإلكتروني."}
                    </p>
                    <button
                        onClick={() => router.push(home)}
                        className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium text-sm"
                    >
                        {english ? "Back to home" : "العودة للرئيسية"}
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-dvh w-full bg-paper px-4 md:px-6" dir={dir} lang={english ? "en" : "ar"}>
            <div className="w-full max-w-4xl m-auto flex flex-col h-full">
                {/* Fixed Header Section */}
                <div className="flex-shrink-0 pt-4 md:pt-8 pb-0">
                    <div className="mb-5 flex min-h-11 items-center">{brand}</div>
                    <div className="mb-5">
                        <h1 className="text-2xl font-bold text-forest mb-3 md:text-4xl">
                            {english ? "Support" : "الدعم"}
                        </h1>
                    </div>
                </div>

                {/* Form Container */}
                <div className="flex-1 overflow-y-auto pb-6">
                    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                        <form onSubmit={handleSubmit} className="space-y-6">
                            {/* Feedback Type Selection */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-3">
                                    {english ? "How can we help?" : "كيف يمكننا مساعدتك؟"}
                                </label>
                                <div className="grid grid-cols-2 gap-3">
                                    {feedbackTypes.map((type) => (
                                        <button
                                            key={type.value}
                                            type="button"
                                            onClick={() =>
                                                setFeedbackType(type.value)
                                            }
                                            className={`p-4 rounded-lg border-2 text-start transition-all ${
                                                feedbackType === type.value
                                                    ? "border-primary bg-secondary"
                                                    : "border-gray-200 hover:border-gray-300"
                                            }`}
                                        >
                                            <div
                                                className={`font-medium ${
                                                    feedbackType === type.value
                                                        ? "text-blue-700"
                                                        : "text-gray-900"
                                                }`}
                                            >
                                                {type.label}
                                            </div>
                                            <div className="text-xs text-gray-500 mt-1">
                                                {type.description}
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Link (for bugs) */}
                            {feedbackType === "bug" && (
                                <div>
                                    <label
                                        htmlFor="link"
                                        className="block text-sm font-medium text-gray-700 mb-2"
                                    >
                                        {english ? "Link to the issue (optional)" : "رابط المشكلة (اختياري)"}
                                    </label>
                                    <input
                                        type="url"
                                        id="link"
                                        value={link}
                                        onChange={(e) =>
                                            setLink(e.target.value)
                                        }
                                        placeholder="https://agdlawai.com/..."
                                        className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                                    />
                                    <p className="text-xs text-gray-500 mt-1">
                                        {english ? "You can paste the URL of the page where the problem occurred." : "يمكنك لصق رابط الصفحة التي واجهت فيها المشكلة."}
                                    </p>
                                </div>
                            )}

                            {/* Subject */}
                            <div>
                                <label
                                    htmlFor="subject"
                                    className="block text-sm font-medium text-gray-700 mb-2"
                                >
                                    {english ? "Subject" : "الموضوع"}
                                </label>
                                <input
                                    type="text"
                                    id="subject"
                                    value={subject}
                                    onChange={(e) => setSubject(e.target.value)}
                                    className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                                    required
                                />
                            </div>

                            {/* Message */}
                            <div>
                                <label
                                    htmlFor="message"
                                    className="block text-sm font-medium text-gray-700 mb-2"
                                >
                                    {english ? "Message" : "الرسالة"}
                                </label>
                                <textarea
                                    id="message"
                                    value={message}
                                    onChange={(e) => setMessage(e.target.value)}
                                    placeholder={english ? "Describe your question, issue or idea…" : "اكتب سؤالك أو المشكلة أو الاقتراح بالتفصيل..."}
                                    rows={5}
                                    className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all resize-none"
                                    required
                                />
                            </div>

                            {/* Email Display (if logged in) */}
                            {user?.email && (
                                <div className="text-sm text-gray-500">
                                    {english ? "Reply address" : "سنرد على"}{" "}
                                    <span className="font-medium">
                                        {user.email}
                                    </span>
                                </div>
                            )}

                            {/* Error Message */}
                            {error && (
                                <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                                    {error}
                                </div>
                            )}

                            {/* Submit Button */}
                            <button
                                type="submit"
                                disabled={
                                    isSubmitting ||
                                    !subject.trim() ||
                                    !message.trim()
                                }
                                className="w-full py-3 px-4 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium flex items-center justify-center gap-2"
                            >
                                {isSubmitting ? (
                                    <>
                                        <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                        <span>{english ? "Sending…" : "جار الإرسال..."}</span>
                                    </>
                                ) : (
                                    <>
                                        <Send className="h-4 w-4" />
                                        <span>{english ? "Send" : "إرسال"}</span>
                                    </>
                                )}
                            </button>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    );
}

