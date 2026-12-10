import { monthlyPrice, monthlyRequests } from "@/lib/billing/plans";
import Link from "next/link";
import {
    ArrowLeft,
    ArrowRight,
    Check,
    FileSearch,
    Search,
    BookOpen,
    CalendarDays,
    MessageSquare,
    Gavel,
    ShieldCheck,
    Languages,
} from "lucide-react";
import { HomeNavigation } from "@/components/home-navigation";
import { SiteLogo } from "@/components/site-logo";

type Locale = "ar" | "en";

type Plan = {
    id: string;
    name: string;
    price: string;
    cadence: string;
    body: string;
    features: string[];
    featured?: boolean;
};

const content = {
    ar: {
        dir: "rtl",
        otherHref: "/en",
        otherLabel: "English",
        otherFlag: "🇺🇸",
        open: "تسجيل الدخول للمنصة",
        nav: ["الهوية", "كيف يعمل", "الرسالة والرؤية", "الأهداف", "الاشتراكات", "تواصل معنا"],
        badge: "منصة ذكاء عقود عربية عابرة للحدود",
        title: "منصة الذكاء الاصطناعي للعقود والأعمال",
        intro:
            "بنية تحتية قانونية ذكية للعالم العربي — تمكّن رواد الأعمال والشركات والمحترفين من صياغة وتحليل وفهم العقود الخليجية والأمريكية والأوروبية بثقة ووضوح أكبر.",
        signup: "ابدأ مجاناً",
        login: "حلّل عقدك الآن",
        identityKicker: "هوية الموقع",
        identityTitle: "مساحة عمل واحدة لفهم العقود ومراجعتها",
        pillars: [
            [
                "ذكاء العقود بالذكاء الاصطناعي",
                "حلّل العقود والاتفاقيات الدولية واستخرج المخاطر والبنود المهمة بلغة عربية واضحة قبل التوقيع.",
            ],
            [
                "مساحة عمل قانونية ذكية",
                "نظّم المستندات والمشاريع ومسارات المراجعة داخل منصة واحدة مصممة للشركات ورواد الأعمال والمتخصصين.",
            ],
            [
                "مساعد ذكي للمستندات والعقود",
                "اسأل عن عقودك الخليجية والأمريكية والأوروبية واحصل على تحليل وصياغة مدعومة بالذكاء الاصطناعي.",
            ],
        ],
        howItWorksTitle: "كيف يعمل",
        howItWorksIntro:
            "مسارات عمل عملية لفهم وتحليل وإدارة العقود الدولية بشكل أسرع وأكثر ذكاءً.",
        howItWorksItems: [
            ["مساعد AGD AI", "اطرح أسئلة على مستنداتك وشغّل مسارات تحليل متعددة الخطوات مع مراجع واضحة."],
            ["المشاريع", "نظّم ملفات الشركات والعقود الدولية داخل مساحات عمل واضحة لكل مشروع."],
            ["تحليل العقود الجدولي", "حوّل مجموعة عقود إلى جدول مراجعة قابل للتتبع والمقارنة والاقتباس."],
            ["أتمتة سير العمل القانوني", "احفظ خطوات تحليل العقود والصياغة المتكررة وشغّلها بنقرة واحدة."],
        ],
        missionTitle: "الرسالة",
        mission:
            "تمكين المتحدثين بالعربية من فهم وتحليل وإدارة العقود الدولية عبر بنية تحتية قانونية ذكية مدعومة بالذكاء الاصطناعي.",
        visionTitle: "الرؤية",
        vision:
            "أن نصبح المنصة العربية الرائدة للذكاء الاصطناعي في قانون الأعمال الدولي وذكاء العقود العابرة للحدود.",
        goalsTitle: "الأهداف",
        goals: [
            "تبسيط العقود القانونية المعقدة للمتحدثين بالعربية.",
            "تمكين الشركات من اتخاذ قرارات قانونية وتجارية أكثر ذكاءً.",
            "ربط الأنظمة القانونية الخليجية والأمريكية والأوروبية بالعالم العربي.",
            "مساعدة الشركات الناشئة والأعمال العابرة للحدود على تقليل المخاطر القانونية.",
        ],
        pricingTitle: "باقات الاشتراك",
        pricingIntro:
            "باقات مرنة لاستخدام AGD LAW AI في تحليل العقود، الصياغة الذكية، وأتمتة سير العمل القانوني.",
        choose: "اشترك الآن",
        freeCta: "ابدأ مجاناً",
        contact: "تواصل معنا",
        finalTitle: "افهم قبل أن توقّع. ارفع عقدك وابدأ بتحليل أوضح لعقود الأعمال الدولية.",
        finalCta: "جرّب AGD AI",
    },
    en: {
        dir: "ltr",
        otherHref: "/",
        otherLabel: "العربية",
        otherFlag: "🇸🇦",
        open: "Log in to app",
        nav: ["Identity", "How it works", "Mission & vision", "Goals", "Pricing", "Contact"],
        badge: "Cross-border Arabic business contract intelligence",
        title: "Arabic AI for Contracts and Business",
        intro:
            "AI legal infrastructure built for the Arabic world — empowering founders, businesses, and professionals to draft, analyze, and understand US, EU, and GCC contracts with confidence.",
        signup: "Start Free",
        login: "Analyze a Contract",
        identityKicker: "Website identity",
        identityTitle: "One workspace for contract review",
        pillars: [
            [
                "AI Contract Intelligence",
                "Analyze international agreements, identify risks, and understand key terms before you sign.",
            ],
            [
                "AI Legal Workspace",
                "Organize contracts, projects, reviews, and repeatable workflows in one workspace built for Arabic-speaking businesses.",
            ],
            [
                "AI Contract Assistant",
                "Ask questions across GCC, US, and European agreements and get AI-powered contract analysis and drafting support.",
            ],
        ],
        howItWorksTitle: "How it works",
        howItWorksIntro:
            "A practical workflow for drafting, analyzing, and managing international contracts faster.",
        howItWorksItems: [
            ["AGD AI Assistant", "Ask questions across your documents and run multi-step contract workflows with clear citations."],
            ["Projects", "Organize company, startup, and cross-border contract files inside focused workspaces."],
            ["Contract review tables", "Turn document sets into cited review tables built for comparison and export."],
            ["Legal workflow automation", "Save repeatable contract analysis and drafting steps and run them in one click."],
        ],
        missionTitle: "Mission",
        mission:
            "Empowering Arabic speakers to understand, analyze, and manage international business contracts through intelligent AI-powered legal infrastructure.",
        visionTitle: "Vision",
        vision:
            "To become the leading Arabic AI platform for international business law and cross-border contract intelligence.",
        goalsTitle: "Goals",
        goals: [
            "Simplify complex legal contracts for Arabic speakers.",
            "Enable smarter international business decisions.",
            "Bridge Arabic, GCC, US, and European legal workflows.",
            "Help startups and businesses reduce legal risks.",
        ],
        pricingTitle: "Subscription tiers",
        pricingIntro:
            "Flexible access to AGD LAW AI for contract intelligence, AI-powered drafting, and legal workflow automation.",
        choose: "Subscribe now",
        freeCta: "Start Free",
        contact: "Contact us",
        finalTitle: "Understand before you sign. Upload an agreement and start with clearer international contract intelligence.",
        finalCta: "Try AGD AI",
    },
} satisfies Record<Locale, Record<string, unknown>>;

const plans = {
    ar: [
        {
            id: "explorer",
            name: "المستكشف",
            price: "مجاني",
            cadence: "",
            body: "للمستقلين والطلاب والمستخدمين الجدد",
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
            id: "business",
            name: "الأعمال",
            price: monthlyPrice("business", "ar"),
            cadence: "شهرياً",
            body: "للشركات الناشئة والمتاجر والوكالات والمستشارين",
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
            id: "founder_pro",
            name: "المؤسس الاحترافية",
            price: monthlyPrice("founder_pro", "ar"),
            cadence: "شهرياً",
            body: "للمؤسسين والشركات الصغيرة والمتوسطة والشركات الدولية",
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
            id: "enterprise",
            name: "المؤسسات",
            price: "مخصص",
            cadence: "",
            body: "لمكاتب المحاماة والشركات الكبرى والجهات الحكومية",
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
    en: [
        {
            id: "explorer",
            name: "Explorer",
            price: "Free",
            cadence: "",
            body: "For freelancers, students, and first-time users",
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
            id: "business",
            name: "Business",
            price: monthlyPrice("business", "en"),
            cadence: "/month",
            body: "For startups, consultants, ecommerce, and agencies",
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
            id: "founder_pro",
            name: "Founder Pro",
            price: monthlyPrice("founder_pro", "en"),
            cadence: "/month",
            body: "For founders, SMEs, and cross-border businesses",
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
            id: "enterprise",
            name: "Enterprise",
            price: "Custom",
            cadence: "",
            body: "For law firms, enterprises, governments, and holding groups",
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
} satisfies Record<Locale, Plan[]>;

const resourceActions = [
    { icon: MessageSquare, ar: "اسأل المساعد القانوني", en: "Ask the legal assistant", href: "/login?callbackUrl=/assistant" },
    { icon: BookOpen, ar: "تصفّح الأنظمة السعودية", en: "Browse Saudi laws", href: "/legal-resources#saudi-sources" },
    { icon: CalendarDays, ar: "أضف موعد عقد", en: "Add a contract deadline", href: "/legal-resources#contract-deadline" },
    { icon: FileSearch, ar: "جهّز ملف PDF", en: "Prepare a contract PDF", href: "/legal-resources#tam-pdf" },
];

const howItWorksImages = [
    "/screenshots/assistant.jpg",
    "/screenshots/projects.jpg",
    "/screenshots/tabular-review.jpg",
    "/screenshots/workflows.jpg",
];

function localizedPath(locale: Locale, path: string) {
    return locale === "ar" ? path : `/en${path}`;
}

function localizedAppPath(locale: Locale, path: string) {
    if (locale === "ar") return path;
    const separator = path.includes("?") ? "&" : "?";
    return `${path}${separator}lang=en`;
}

function LanguageSwitcher({ locale }: { locale: Locale }) {
    const t = content[locale];
    return (
        <Link
            href={t.otherHref as string}
            className="inline-flex items-center gap-2 rounded-xl border border-[#c1d2c2] bg-white px-3 py-2 text-sm font-semibold text-forest transition hover:bg-[#e8f0e6]"
        >
            <Languages size={17} aria-hidden="true" />
            <span>{t.otherLabel as string}</span>
        </Link>
    );
}

function SubscribeButton({
    plan,
    locale,
    label,
}: {
    plan: Plan;
    locale: Locale;
    label: string;
}) {
    if (plan.id === "explorer" || plan.id === "enterprise") {
        return (
            <Link
                href={plan.id === "enterprise" ? localizedPath(locale, "/contact?topic=enterprise") : localizedAppPath(locale, "/signup")}
                className="mt-7 inline-flex w-full items-center justify-center rounded-xl border border-forest px-4 py-3 text-sm font-bold text-forest transition hover:bg-forest hover:text-white"
            >
                {label}
            </Link>
        );
    }

    return (
        <Link
            href={localizedPath(locale, `/subscription?plan=${plan.id}`)}
            className={`mt-7 inline-flex w-full items-center justify-center rounded-md px-4 py-3 text-sm font-bold transition ${
                plan.featured
                    ? "bg-secondary text-forest hover:bg-sage"
                    : "border border-forest text-forest hover:bg-forest hover:text-white"
            }`}
        >
            {label}
        </Link>
    );
}

export function HomePage({ locale = "ar" }: { locale?: Locale }) {
    const t = content[locale];
    const Icon = locale === "ar" ? ArrowLeft : ArrowRight;
    const navTargets = ["#identity", "#how-it-works", "#mission", "#goals", "#pricing", localizedPath(locale, "/contact")];

    return (
        <main className="public-page min-h-screen bg-paper text-forest" dir={t.dir as string}>
            <header className="border-b border-border bg-paper">
                <div className="public-bar mx-auto max-w-7xl">
                    <SiteLogo asLink size="sm" href={localizedPath(locale, "") || "/"} />
                    <HomeNavigation items={t.nav} targets={navTargets} locale={locale} />
                    <LanguageSwitcher locale={locale} />
                    <Link href={localizedAppPath(locale, "/login?callbackUrl=/assistant")} className="desktop-login action-primary">
                        {t.open}
                    </Link>
                </div>
            </header>

            <section className="home-hero">
                <div className="mx-auto grid max-w-7xl items-center gap-7 px-5 py-8 md:grid-cols-[1.05fr_0.95fr] md:gap-10 md:px-8 md:py-14">
                    <div className="min-w-0 text-start">
                        <h1 className="hero-heading font-extrabold">{t.title}</h1>
                        <p className="mt-4 max-w-xl text-base leading-8 text-[#40584d] md:text-lg md:leading-9">{t.intro}</p>
                        <form action="/legal-resources#saudi-sources" method="get" role="search" className="legal-source-search">
                            <label htmlFor="home-law-query" className="sr-only">{locale === "ar" ? "بحث في فهرس الأنظمة السعودية" : "Search the Saudi law index"}</label>
                            <Search aria-hidden="true" size={20} />
                            <input id="home-law-query" name="q" type="search" maxLength={180}
                                placeholder={locale === "ar" ? "ابحث في فهرس الأنظمة السعودية…" : "Search the Saudi law index…"} />
                            <button type="submit">{locale === "ar" ? "بحث" : "Search"}</button>
                        </form>
                        <div className="mt-4 flex flex-wrap gap-3">
                            <Link href={localizedAppPath(locale, "/signup")} className="action-primary">
                                {t.signup}<Icon size={17} aria-hidden="true" />
                            </Link>
                            <Link href={localizedAppPath(locale, "/login")} className="action-outline">{t.login}</Link>
                        </div>
                    </div>
                    <img src="/poster-documents.webp" alt="" width="580" height="292" fetchPriority="high" className="hero-photo" />
                </div>
            </section>

            <nav aria-label={locale === "ar" ? "أدوات قانونية" : "Legal tools"} className="service-links mx-auto grid max-w-7xl grid-cols-2 gap-2 px-5 pt-5 sm:gap-3 md:grid-cols-4 md:px-8">
                {resourceActions.map(({ icon: ServiceIcon, ar, en, href }) => (
                    <Link key={href} href={href.startsWith("/login") ? localizedAppPath(locale, href) : href}
                        className="flex min-h-16 items-center gap-2 rounded-xl border border-border p-3 text-sm font-bold text-forest hover:underline sm:gap-3 sm:p-4">
                        <ServiceIcon aria-hidden="true" size={21} className="shrink-0" />
                        {locale === "ar" ? ar : en}
                    </Link>
                ))}
            </nav>
            <section className="mx-auto max-w-7xl px-5 py-4 md:px-8"><p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-7 text-slate-700">{locale === "ar" ? "المخرجات مولّدة بالذكاء الاصطناعي لأغراض معلوماتية ومساندة الأعمال، ولا تعد استشارة قانونية أو رأياً قانونياً معتمداً. راجع محامياً مرخصاً قبل اتخاذ قرار جوهري أو توقيع عقد." : "AI-generated information and draft assistance are not professional legal advice or a certified legal opinion. Consult licensed counsel before material decisions or signing."}</p></section>
            <section id="identity" className="mx-auto max-w-7xl px-5 py-10 md:py-14 md:px-8">

                <h2 className="mt-3 max-w-3xl text-3xl font-extrabold text-forest md:text-4xl">
                    {t.identityTitle as string}
                </h2>
                <div className="pillar-grid mt-8 grid gap-4 md:grid-cols-3">
                    {(t.pillars as string[][]).map(([title, body], index) => {
                        const PillarIcon = [Gavel, ShieldCheck, FileSearch][index];
                        return (
                            <article key={title} className="rounded-xl border border-border bg-white p-6">
                                <PillarIcon size={24} className="mb-5 text-[#2e7d63]" aria-hidden="true" />
                                <h3 className="text-xl font-bold text-forest">{title}</h3>
                                <p className="mt-4 leading-8 text-[#485a51]">{body}</p>
                            </article>
                        );
                    })}
                </div>
            </section>

            <section id="how-it-works" className="bg-paper">
                <div className="mx-auto max-w-7xl px-5 py-10 md:py-14 md:px-8">
                    <div className="max-w-3xl">
                        <p className="text-sm font-bold text-[#476647]">{t.howItWorksTitle as string}</p>
                        <h2 className="mt-3 text-3xl font-extrabold text-forest md:text-4xl">
                            {t.howItWorksIntro as string}
                        </h2>
                    </div>
                    <div className="mt-9 grid gap-5 lg:grid-cols-2">
                        {(t.howItWorksItems as string[][]).map(([title, body], index) => (
                            <article key={title} className="overflow-hidden rounded-xl border border-border bg-white">
                                <div className="bg-[#e6eee2] p-4 md:p-6">
                                    <img loading="lazy"
                                        src={howItWorksImages[index]}
                                        alt={title}
                                        className="aspect-[16/11] w-full rounded-md object-cover object-top shadow-sm"
                                    />
                                </div>
                                <div className="p-6">
                                    <h3 className="text-2xl font-extrabold text-forest">{title}</h3>
                                    <p className="mt-3 leading-8 text-[#485a51]">{body}</p>
                                </div>
                            </article>
                        ))}
                    </div>
                </div>
            </section>

            <section id="mission" className="bg-white">
                <div className="mx-auto grid max-w-7xl gap-5 px-5 py-10 md:py-14 md:grid-cols-2 md:px-8">
                    <article className="rounded-xl border border-border p-7">
                        <p className="text-sm font-bold text-[#476647]">{t.missionTitle as string}</p>
                        <p className="mt-4 text-lg leading-9 text-[#485a51]">{t.mission as string}</p>
                    </article>
                    <article className="rounded-xl border border-border p-7">
                        <p className="text-sm font-bold text-[#476647]">{t.visionTitle as string}</p>
                        <p className="mt-4 text-lg leading-9 text-[#485a51]">{t.vision as string}</p>
                    </article>
                </div>
            </section>

            <section id="goals" className="mx-auto max-w-7xl px-5 py-10 md:py-14 md:px-8">
                <div className="grid gap-8 md:grid-cols-[0.7fr_1.3fr]">
                    <h2 className="text-3xl font-extrabold text-forest">{t.goalsTitle as string}</h2>
                    <div className="grid gap-3">
                        {(t.goals as string[]).map((goal) => (
                            <div key={goal} className="flex items-start gap-3 rounded-xl border border-border bg-white p-4">
                                <Check size={20} className="mt-1 shrink-0 text-[#2e7d63]" aria-hidden="true" />
                                <p className="leading-7 text-[#42444c]">{goal}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            <section id="sign-contract" className="mx-auto max-w-7xl px-5 py-12 md:px-8">
                <div className="rounded-xl border border-border bg-paper p-6 md:p-8">
                    <h2 className="text-2xl font-bold text-forest">{locale === "ar" ? "من المراجعة إلى التوقيع مع وقّع WG3" : "From contract review to signing with WG3"}</h2>
                    <p className="mt-3 leading-8 text-[#485a51]">{locale === "ar" ? "حلّل العقد وصغ مسودته هنا، ثم أرسل النسخة النهائية التي اعتمدتها للتوقيع الإلكتروني عبر منصتنا الشقيقة. لا يتم نقل مستنداتك أو حسابك تلقائياً." : "Review and draft here, then send your approved final version for electronic signature through our sister platform. Documents and accounts are not transferred automatically."}</p>
                    <div className="mt-5 flex flex-wrap gap-3">
                        <a href="/legal-resources#wg3-handoff" className="inline-flex min-h-12 items-center rounded-lg bg-forest px-5 py-3 font-bold text-white">
                            {locale === "ar" ? "جهّز ملفك للتوقيع" : "Prepare a PDF for signing"}
                        </a>
                        <a href="https://wg3.wasfai.com" rel="noreferrer" className="inline-flex min-h-12 items-center rounded-lg border px-5 py-3 font-bold">
                            {locale === "ar" ? "انتقل إلى وقّع" : "Open WG3"}
                        </a>
                    </div>
                </div>
            </section>

            <section id="pricing" className="bg-paper">
                <div className="mx-auto max-w-7xl px-5 py-10 md:py-14 md:px-8">
                    <div className="max-w-3xl">
                        <p className="text-sm font-bold text-[#476647]">{t.pricingTitle as string}</p>
                        <h2 className="mt-3 text-3xl font-extrabold text-forest md:text-4xl">
                            {t.pricingIntro as string}
                        </h2>
                    </div>
                    <div className="mt-9 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        {plans[locale].map((plan) => (
                            <article
                                key={plan.id}
                                className={`rounded-xl border p-6 ${
                                    plan.featured
                                        ? "border-[#96b29a] bg-secondary text-forest shadow-sm"
                                        : "border-border bg-white text-forest"
                                }`}
                            >
                                <p className={`text-sm font-bold ${plan.featured ? "text-[#375b40]" : "text-[#476647]"}`}>
                                    {plan.body}
                                </p>
                                <h3 className="mt-2 text-2xl font-extrabold">{plan.name}</h3>
                                <div className="mt-5">
                                    <span className="text-3xl font-extrabold">{plan.price}</span>
                                    <span className={`mx-2 text-sm ${plan.featured ? "text-[#495c50]" : "text-[#666]"}`}>
                                        {plan.cadence}
                                    </span>
                                </div>
                                <ul className="mt-6 space-y-3">
                                    {plan.features.map((feature) => (
                                        <li key={feature} className="flex items-start gap-2 text-sm leading-6">
                                            <Check
                                                size={16}
                                                className={`mt-1 shrink-0 ${plan.featured ? "text-[#375b40]" : "text-[#2e7d63]"}`}
                                                aria-hidden="true"
                                            />
                                            <span className={plan.featured ? "text-[#314b3c]" : "text-[#4d4f57]"}>
                                                {feature}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                                <SubscribeButton
                                    plan={plan}
                                    locale={locale}
                                    label={
                                        plan.id === "explorer"
                                            ? (t.freeCta as string)
                                            : plan.id === "enterprise" ? t.contact : t.choose
                                    }
                                />
                            </article>
                        ))}
                    </div>
                </div>
            </section>

            <section className="bg-forest text-white">
                <div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-12 md:flex-row md:items-center md:justify-between md:px-8">
                    <h2 className="max-w-3xl text-3xl font-extrabold">{t.finalTitle as string}</h2>
                    <Link
                        href={localizedAppPath(locale, "/login?callbackUrl=/assistant")}
                        className="inline-flex items-center justify-center gap-2 rounded-md bg-white px-5 py-3 text-sm font-bold text-forest transition hover:bg-secondary"
                    >
                        {t.finalCta as string}
                        <Icon size={16} aria-hidden="true" />
                    </Link>
                </div>
            </section>
            <footer className="mx-auto flex max-w-7xl flex-wrap gap-x-6 px-5 py-3 text-sm font-bold">
                <Link href={localizedPath(locale, "/terms")}>{locale === "ar" ? "شروط الاستخدام" : "Terms of Use"}</Link>
                <Link href={localizedPath(locale, "/privacy")}>{locale === "ar" ? "سياسة الخصوصية" : "Privacy Policy"}</Link>
                <Link href={localizedPath(locale, "/contact")}>{t.contact}</Link>
            </footer>
        </main>
    );
}
