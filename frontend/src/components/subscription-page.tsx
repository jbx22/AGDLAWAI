"use client";

import { BankOrder } from "./bank-order";
import { ExplorerActivation } from "@/components/explorer-activation";
import { LogoutButton } from "@/components/logout-button";
import { useAuth } from "@/contexts/AuthContext";
import { useUserProfile } from "@/contexts/UserProfileContext";
import { BILLING_PLANS, monthlyPrice, monthlyRequests, type BillingPlanId } from "@/lib/billing/plans";
import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import Link from "next/link";
import { SiteLogo } from "@/components/site-logo";

const arPayment: Record<string, string> = {
  login_required: "سجل الدخول أو أنشئ حساباً قبل اختيار الباقة حتى نربط الاشتراك بحسابك.",
  moyasar_not_configured: "بوابة الدفع غير مفعلة بعد. يرجى التواصل مع الدعم.",
  moyasar_error: "تعذر إنشاء فاتورة الدفع. حاول مرة أخرى أو تواصل مع الدعم.",
  invalid_plan: "الباقة المحددة غير صحيحة. اختر إحدى الباقات المعروضة.",
  success: "تم تأكيد الدفع وتحديث باقتك.",
  pending: "عملية الدفع معلقة. سيتم تحديث باقتك عند تأكيد الدفع.",
};

const enPayment: Record<string, string> = {
  login_required: "Sign in or create an account before selecting a plan so we can link the subscription to your account.",
  moyasar_not_configured: "Payment gateway is not configured yet. Please contact support.",
  moyasar_error: "Failed to create payment invoice. Try again or contact support.",
  invalid_plan: "The selected plan is invalid. Choose one of the available plans.",
  success: "Payment confirmed. Your plan has been updated.",
  pending: "Payment is pending. Your plan will be updated once payment is confirmed.",
};

const content = {
  ar: {
    dir: "rtl",
    title: "باقات الاشتراك",
    subtitle: "اختر الباقة المناسبة لاحتياجاتك القانونية والذكاء الاصطناعي",
    currentPlan: (tier: string) => `باقتك الحالية: ${tier}. تختلف حدود استخدام الذكاء الاصطناعي بحسب الباقة.`,
    currentBadge: "الباقة الحالية",
    subscribe: "اشترك الآن",
    redirecting: "جارٍ التحويل إلى Moyasar",
    poweredBy: "تتم معالجة المدفوعات عبر Moyasar. بعد نجاح الدفع يتم تحديث الباقة تلقائياً.",
    plans: [
      {
        id: "explorer" as BillingPlanId,
        name: "المستكشف",
        audience: "للمستقلين والطلاب والمستخدمين الجدد",
        price: "مجاني",
        cadence: "",
        features: [
          monthlyRequests("explorer", "ar"),
          "شروح مبسطة للعقود بالذكاء الاصطناعي",
          "تلخيص عقود عربي ↔ إنجليزي",
          "مراجعة أساسية لعقود NDA",
          "رفع PDF و DOCX",
          "تصدير المستندات المتاح حسب الأداة",
        ],
      },
      {
        id: "business" as BillingPlanId,
        name: "الأعمال",
        audience: "للشركات الناشئة والمتاجر والوكالات والمستشارين",
        price: monthlyPrice("business", "ar"),
        cadence: "شهرياً",
        features: [
          monthlyRequests("business", "ar"),
          "إنشاء العقود بالذكاء الاصطناعي",
          "تحديد المخاطر المحتملة",
          "دعم العقود العربية والإنجليزية",
          "دعم العقود الأمريكية والأوروبية والخليجية",
          "اقتراحات إعادة الصياغة",
          "تصدير المسودات المتاح حسب الأداة",
          "دعم فني عبر البريد الإلكتروني",
        ],
      },
      {
        id: "founder_pro" as BillingPlanId,
        name: "المؤسس الاحترافية",
        audience: "للمؤسسين والشركات الصغيرة والمتوسطة والشركات الدولية",
        price: monthlyPrice("founder_pro", "ar"),
        cadence: "شهرياً",
        features: [
          monthlyRequests("founder_pro", "ar"),
          "تحليل متقدم للمستندات",
          "شرح بند ببند للعقود",
          "اقتراحات تفاوض ذكية",
          "مقارنة بين عدة عقود",
          "اقتراحات Redline ذكية",
          "قوالب استثمار وشراكات",
          "دعم فني أولوية",
        ],
        featured: true,
      },
      {
        id: "enterprise" as BillingPlanId,
        name: "المؤسسات",
        audience: "لمكاتب المحاماة والشركات الكبرى والجهات الحكومية",
        price: "مخصص",
        cadence: "",
        features: [
          "استضافة خاصة",
          "تشغيل داخلي Self-Hosted",
          "مساحات عمل للفرق",
          "API للمطورين",
          "تدريب مخصص للذكاء الاصطناعي العربي",
          "ربط قواعد المعرفة الداخلية",
          "نظام دخول موحد SSO",
          "أدوات أمان وامتثال",
          "مدير حساب ودعم مخصص",
        ],
      },
    ],
  },
  en: {
    dir: "ltr",
    title: "Subscription Tiers",
    subtitle: "Choose the plan that fits your legal and AI needs",
    currentPlan: (tier: string) => `Your current plan: ${tier}. AI usage limits depend on your plan.`,
    currentBadge: "Current Plan",
    subscribe: "Subscribe Now",
    redirecting: "Redirecting to Moyasar",
    poweredBy: "Payments are processed via Moyasar. Your plan updates automatically after successful payment.",
    plans: [
      {
        id: "explorer" as BillingPlanId,
        name: "Explorer",
        audience: "For freelancers, students, and first-time users",
        price: "Free",
        cadence: "",
        features: [
          monthlyRequests("explorer", "en"),
          "Basic AI explanations",
          "Arabic ↔ English contract summaries",
          "Basic NDA review",
          "Upload PDF/DOCX",
          "Document exports where supported",
        ],
      },
      {
        id: "business" as BillingPlanId,
        name: "Business",
        audience: "For startups, consultants, ecommerce, and agencies",
        price: monthlyPrice("business", "en"),
        cadence: "/month",
        features: [
          monthlyRequests("business", "en"),
          "AI contract drafting",
          "Potential risk screening",
          "Arabic + English contracts",
          "US/EU/GCC contract support",
          "AI rewrite suggestions",
          "Draft exports where supported",
          "Email support",
        ],
      },
      {
        id: "founder_pro" as BillingPlanId,
        name: "Founder Pro",
        audience: "For founders, SMEs, and cross-border businesses",
        price: monthlyPrice("founder_pro", "en"),
        cadence: "/month",
        features: [
          monthlyRequests("founder_pro", "en"),
          "Advanced document analysis",
          "Clause-by-clause explanations",
          "AI negotiation suggestions",
          "Multi-document comparison",
          "Smart redline recommendations",
          "Investor/legal templates",
          "Priority support",
        ],
        featured: true,
      },
      {
        id: "enterprise" as BillingPlanId,
        name: "Enterprise",
        audience: "For law firms, enterprises, governments, and holding groups",
        price: "Custom",
        cadence: "",
        features: [
          "Private deployment",
          "Self-hosted options",
          "Team workspaces",
          "API access",
          "Arabic legal fine-tuning",
          "Internal knowledge integration",
          "SSO",
          "Compliance/security controls",
          "Dedicated onboarding",
        ],
      },
    ],
  },
};

type Invoice = { reference: string | null; plan: string; amount: number; currency: string; date: string };
type Billing = { bank?:boolean; previousPlan: string | null; sandbox: boolean; currentPeriodEnd: string | null; status: string; invoices: Invoice[] };

export function SubscriptionPage({ checkoutEnabled, testMode, trialEnabled, locale, selectedPlan, payment }: {
  checkoutEnabled: boolean; testMode: boolean; trialEnabled: boolean; locale: "ar" | "en"; selectedPlan?: string; payment?: string;
}) {
  const { isAuthenticated, authLoading } = useAuth();
  const { profile, reloadProfile, loading: profileLoading } = useUserProfile();
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [billing, setBilling] = useState<Billing | null>(null);
  const [failed, setFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const reset = () => setSubmitting(null);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);
  useEffect(() => {
    setBilling(null);
    setFailed(false);
    if (!isAuthenticated) return;
    const abort = new AbortController();
    fetch("/api/billing/status", { cache: "no-store", signal: abort.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const data: Billing = await response.json();
        if (!abort.signal.aborted) setBilling(data);
      })
      .catch(() => { if (!abort.signal.aborted) setFailed(true); });
    return () => abort.abort();
  }, [isAuthenticated, refresh, profile?.tier]);

  const ar = locale === "ar";
  const prefix = ar ? "" : "/en";
  const t = content[locale];
  const messages = ar ? arPayment : enPayment;
  const ordered = [...t.plans].sort((a, b) => Number(b.id === selectedPlan) - Number(a.id === selectedPlan));
  const formatDate = (value: string) => new Date(value).toLocaleDateString(ar ? "ar-SA" : "en-GB", { calendar: "gregory", timeZone: "Asia/Riyadh" });
  const contact = prefix + "/contact";
  const billingContact = contact + "?topic=billing";
  return <main className="billing-page mx-auto flex max-w-7xl flex-col gap-5 px-4 pb-10 md:px-8" dir={t.dir} lang={locale}>
    <nav className="flex flex-wrap items-center justify-between gap-3 border-b py-2 text-sm font-bold">
      <SiteLogo size="sm" asLink href={prefix || "/"} />
      <div className="flex flex-wrap items-center gap-2">
        <Link href={isAuthenticated ? "/account" : prefix + "/login"}>{isAuthenticated ? (ar ? "حسابي" : "My account") : (ar ? "تسجيل الدخول" : "Log in")}</Link>
        {isAuthenticated && <LogoutButton locale={locale} />}
      </div>
    </nav>
    <header className="rounded-2xl border bg-secondary p-5 md:p-8">
      <h1 className="text-3xl font-extrabold">{t.title}</h1>
      <p className="mt-2 leading-7">{t.subtitle}</p>
      {isAuthenticated && profile && <p className="mt-3 text-sm font-bold">{t.currentPlan(profile.tier)}</p>}
      {billing?.currentPeriodEnd && <p className="mt-2 text-sm">{billing.status === "expired" ? (ar ? "انتهت الفترة المدفوعة في " : "Paid term ended on ") : (ar ? "تنتهي الفترة المدفوعة في " : "Paid term ends on ")}{formatDate(billing.currentPeriodEnd)}</p>}
    </header>
    <p className="text-sm leading-7">{ar ? "تغطي الباقات أدوات المنصة ومسودات الذكاء الاصطناعي. التجديد يدوي عند نهاية الفترة المدفوعة." : "Plans cover the software and AI-assisted drafts. Renew manually at the end of a paid term."}</p>
    {testMode && <p role="note" className="rounded-xl border bg-lilac p-4 text-sm font-bold">{ar ? "الدفع تجريبي. استخدم بيانات اختبار ميسر فقط. لن يُخصم أي مبلغ. تتغيّر الباقة لحسابات الاختبار المخصصة فقط." : "Test checkout. Use Moyasar test payment details only. No money is charged. Only designated test accounts can change plans."}</p>}
    {payment === "test_return" && <p role="status" className="rounded-xl border bg-secondary p-4">{ar ? "عدت من الدفع التجريبي. لم يُخصم أي مبلغ." : "You have returned from test checkout. No money was charged."}</p>}
    {!checkoutEnabled && !billing?.bank && <p className="rounded-xl border bg-peach p-4 text-sm">{ar ? "للاستفسار عن اشتراك مدفوع أو فاتورة، تواصل مع فريق الفوترة. الدفع الإلكتروني غير متاح حالياً." : "For a paid subscription or an invoice, contact billing. Online checkout is currently unavailable."}</p>}
    {payment && messages[payment] && <p role="status" className="rounded-xl border bg-[#f4ecda] p-4">{messages[payment]}</p>}
    <ExplorerActivation english={!ar} enabled={trialEnabled} />
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {ordered.map(plan => {
        const isPaid = plan.id === "business" || plan.id === "founder_pro";
        const current = isAuthenticated && profile?.tier === BILLING_PLANS[plan.id].tier && !(isPaid && billing?.status === "expired");
        const renewing = isPaid && (current || billing?.previousPlan === plan.id);
        const signupHref = prefix + "/signup?callbackUrl=" + encodeURIComponent(trialEnabled ? prefix + "/subscription?plan=explorer" : "/legal-resources");
        const loginHref = prefix + "/login?callbackUrl=" + encodeURIComponent(prefix + "/subscription?plan=" + plan.id);
        const billable = isPaid && checkoutEnabled && isAuthenticated;
        const action = plan.id === "enterprise" ? contact + "?topic=enterprise" : isPaid ? (checkoutEnabled ? loginHref : billingContact)
          : isAuthenticated ? (trialEnabled && profile?.tier === "Free" ? "#explorer-trial" : "/legal-resources") : signupHref;
        const label = plan.id === "enterprise" ? (ar ? "تواصل مع المبيعات" : "Contact sales")
          : isPaid && !checkoutEnabled ? (ar ? "تواصل مع الفوترة" : "Contact billing")
          : plan.id === "explorer" ? (isAuthenticated ? (trialEnabled && profile?.tier === "Free" ? (ar ? "فعّل باقة المستكشف" : "Activate Explorer") : (ar ? "افتح الموارد المجانية" : "Open free resources")) : (ar ? "ابدأ مجاناً" : "Start free"))
          : renewing && billable ? (testMode ? (ar ? "جرّب التجديد" : "Test renewal") : (ar ? "جدّد الاشتراك" : "Renew subscription"))
          : testMode ? (ar ? "جرّب الدفع" : "Try test checkout")
          : t.subscribe;
        return <article key={plan.id} className={`flex min-w-0 flex-col rounded-2xl border p-5 ${plan.featured ? "border-[#a4bba4] bg-[#e7eee3]" : "bg-white"}`}>
          <h2 className="text-2xl font-extrabold">{plan.name}</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{plan.audience}</p>
          <p className="my-4"><strong className="text-3xl">{plan.price}</strong> <span>{plan.cadence}</span></p>
          <ul className="mb-6 flex-1 space-y-2">{plan.features.map(feature =>
            <li key={feature} className="flex items-start gap-2 text-sm leading-6"><Check size={16} className="mt-1 shrink-0" aria-hidden="true" />{feature}</li>)}</ul>
          {current && billable && <p className="mb-2 text-center font-bold">{t.currentBadge}</p>}
          {current && !billable ? <p className="action-outline text-center">{t.currentBadge}</p>
            : authLoading || (isAuthenticated && profileLoading) ? <p className="min-h-12 animate-pulse rounded-xl bg-muted" aria-busy="true" />
            : billable ? <form action="/api/billing/moyasar/checkout" method="post" onSubmit={() => setSubmitting(plan.id)}>
                <input type="hidden" name="plan" value={plan.id} /><input type="hidden" name="locale" value={locale} />
                <button type="submit" disabled={submitting !== null || !billing} className="action-primary w-full disabled:opacity-60">{submitting === plan.id ? t.redirecting : label}</button>
              </form> : <Link href={action} className="action-outline">{label}</Link>}
        </article>;
      })}
    </div>
    {isAuthenticated && billing?.bank && <BankOrder ar={ar} onPaid={()=>{void reloadProfile();setRefresh(x=>x+1)}}/>}
    {isAuthenticated && <section className="rounded-2xl border bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{billing?.sandbox ? (ar ? "فواتير الاختبار" : "Test invoices") : ar ? "أحدث الفواتير المدفوعة" : "Recent paid invoices"}</h2>
        <button className="action-outline" onClick={() => { void reloadProfile(); setRefresh(value => value + 1); }}>{ar ? "تحديث" : "Refresh"}</button>
      </div>
      <div aria-live="polite" className="mt-3 text-sm leading-7">
        {failed ? (ar ? "تعذر تحميل الفواتير. اضغط تحديث للمحاولة مجدداً." : "Invoices could not load. Select Refresh to try again.")
          : !billing ? (ar ? "جارٍ تحميل الفواتير…" : "Loading invoices…")
          : billing.invoices.length === 0 ? (ar ? "لا توجد فواتير مدفوعة لهذا الحساب." : "This account has no paid invoices.")
          : <ul>{billing.invoices.map((invoice, i) => <li key={invoice.reference ?? i} className="flex flex-wrap justify-between gap-x-4 border-t py-3">
              <span>{t.plans.find(plan => plan.id === invoice.plan)?.name ?? invoice.plan} · {formatDate(invoice.date)}</span>
              <strong>{new Intl.NumberFormat(ar ? "ar-SA" : "en-GB", { style: "currency", currency: invoice.currency }).format(invoice.amount / 100)}</strong>
              {invoice.reference && <span className="basis-full break-all text-muted-foreground">{ar ? "مرجع الفاتورة" : "Invoice reference"} <bdi>{invoice.reference}</bdi></span>}
            </li>)}</ul>}
      </div>
    </section>}
  </main>;
}
