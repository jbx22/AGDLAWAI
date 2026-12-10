import Link from "next/link";
import { SiteLogo } from "@/components/site-logo";

const policies = {
    terms: {
        en: {
            title: "Terms of Use",
            sections: [
                ["Using AGD", "AGD Law AI provides software for drafting, organizing and reviewing business contracts. Review AI-generated text, citations, dates and translations before relying on them. For advice about your rights, obligations or a decision to sign, consult a qualified lawyer."],
                ["Your workspace", "Keep your sign-in details private. Upload or share material only when you have permission to use it with the tools and providers you select. You are responsible for checking drafts and choosing who receives a document."],
                ["Plans and payment", "The subscription page shows the price in Saudi riyals, included requests and access period for each plan. Where online payment is available, check the invoice amount before paying. Paid periods renew manually. Contact AGD about an invoice, an incorrect charge or a payment you do not recognize."],
                ["Connected tools", "Connecting a storage account, extracting text, running AI analysis or handing off a document for signature can involve another service. Review the account, file, recipient and permissions at each step."],
            ],
        },
        ar: {
            title: "شروط الاستخدام",
            sections: [
                ["استخدام المنصة", "توفر منصة AGD LAW AI أدوات لصياغة عقود الأعمال وتنظيمها ومراجعتها. تحقق من النصوص والمراجع والتواريخ والترجمات التي يولّدها الذكاء الاصطناعي قبل الاعتماد عليها. استشر محامياً مؤهلاً بشأن حقوقك أو التزاماتك أو قرار التوقيع."],
                ["مساحة العمل", "حافظ على سرية بيانات الدخول. ارفع المستندات أو شاركها فقط عندما يكون لديك إذن باستخدامها مع الأدوات ومزودي الخدمة الذين تختارهم. تقع على عاتقك مسؤولية مراجعة المسودات وتحديد من يتلقى المستند."],
                ["الباقات والدفع", "تعرض صفحة الاشتراك سعر كل باقة بالريال السعودي والطلبات المشمولة ومدة الاستخدام. عندما يتاح الدفع الإلكتروني، راجع مبلغ الفاتورة قبل السداد. تجديد الفترات المدفوعة يدوي. تواصل معنا للاستفسار عن فاتورة أو مبلغ غير صحيح أو عملية دفع لا تعرفها."],
                ["الأدوات المتصلة", "قد يتطلب ربط حساب التخزين أو استخراج النص أو تحليله أو تجهيز ملف للتوقيع استخدام خدمة أخرى. راجع الحساب والملف والمستلم والأذونات في كل خطوة."],
            ],
        },
    },
    privacy: {
        en: {
            title: "Privacy Policy",
            sections: [
                ["Accounts and sessions", "AGD uses your email address, account identifier and sign-in session cookies to recognize your account and control workspace access. You can also provide a name and organization. If you choose Google sign-in, Google shares your account identifier, email and basic profile with AGD."],
                ["Files and AI requests", "AGD stores workspace content such as uploaded documents, projects, prompts and saved results so you can return to them. When you use an extraction or AI tool, the document or relevant text and your instructions can be processed by the service powering that tool. Consider removing personal information the task does not require."],
                ["Connected services", "Google Drive access uses a separate connection. When you select a file for import, AGD processes the selected content. PDF processing can use the Tam PDF service. Opening the WG3 signing site from AGD lets you choose the document to share there."],
                ["Billing and support", "For hosted checkout, AGD sends Moyasar the amount, plan and account reference. AGD records confirmed invoice references, amounts and subscription periods. Contact inquiries contain the details and message you submit, so the team can respond."],
                ["Your requests", "You can review your workspace and account settings. To ask about access, correction or deletion of your information, contact AGD using the email associated with your account. Identify the record or document concerned and omit passwords, payment card details and document contents from your first message."],
            ],
        },
        ar: {
            title: "سياسة الخصوصية",
            sections: [
                ["الحساب وجلسات الدخول", "تستخدم المنصة بريدك الإلكتروني ومعرّف الحساب وملفات تعريف الارتباط الخاصة بالجلسة للتعرف على حسابك وضبط الوصول إلى مساحة العمل. يمكنك أيضاً إضافة اسمك واسم المنشأة. عند اختيار الدخول عبر Google، تشارك Google مع المنصة معرّف الحساب والبريد الإلكتروني وبيانات الملف الشخصي الأساسية."],
                ["الملفات وطلبات الذكاء الاصطناعي", "تحفظ المنصة محتوى مساحة العمل، مثل المستندات المرفوعة والمشاريع والأسئلة والنتائج المحفوظة، لتتمكن من الرجوع إليها. عند تشغيل أداة استخراج أو تحليل، قد تعالج الخدمة المشغلة للأداة المستند أو النص المرتبط بطلبك وتعليماتك. احذف ما لا تتطلبه المهمة من بيانات شخصية قبل الإرسال."],
                ["الخدمات المتصلة", "يتطلب الوصول إلى Google Drive ربطاً منفصلاً. عند اختيار ملف للاستيراد تعالج المنصة محتواه. قد تُستخدم خدمة Tam PDF لمعالجة ملفات PDF. وعند الانتقال إلى منصة وقّع WG3 تختار المستند الذي ترغب في مشاركته هناك."],
                ["الفوترة والدعم", "عند الدفع عبر صفحة مستضافة، ترسل المنصة إلى ميسر المبلغ والباقة ومرجع الحساب. تسجل المنصة مراجع الفواتير المؤكدة والمبالغ وفترات الاشتراك. تتضمن طلبات التواصل التفاصيل والرسالة التي ترسلها حتى يتمكن الفريق من الرد."],
                ["طلباتك", "يمكنك مراجعة مساحة العمل وإعدادات الحساب. لطلب الوصول إلى معلوماتك أو تصحيحها أو حذفها، تواصل معنا من البريد المرتبط بحسابك وحدد السجل أو المستند المقصود. تجنب إدراج كلمات المرور وبيانات البطاقة ومحتوى المستند في رسالتك الأولى."],
            ],
        },
    },
};

export function PolicyPage({ kind, locale }: { kind: keyof typeof policies; locale: "ar" | "en" }) {
    const ar = locale === "ar";
    const prefix = ar ? "" : "/en";
    const page = policies[kind][locale];
    return <main className="policy-page min-h-dvh bg-background" dir={ar ? "rtl" : "ltr"} lang={locale}>
        <header className="border-b bg-white">
            <div className="public-bar mx-auto max-w-4xl">
                <SiteLogo size="sm" asLink href={prefix || "/"} />
                <Link href={(ar ? "/en/" : "/") + kind} className="action-outline">{ar ? "English" : "العربية"}</Link>
            </div>
        </header>
        <article className="mx-auto max-w-3xl px-5 py-10 md:py-16">
            <h1 className="text-4xl font-extrabold">{page.title}</h1>
            <p className="mt-3 text-sm text-muted-foreground">{ar ? "آخر تحديث في 10 ديسمبر 2026" : "Updated 10 December 2026"}</p>
            {page.sections.map(([title, body]) => <section key={title} className="mt-7 border-t pt-5">
                <h2 className="text-xl font-bold">{title}</h2><p className="mt-2 leading-8">{body}</p>
            </section>)}
            <nav className="mt-7 flex flex-wrap items-center gap-5 border-t pt-5 text-sm font-bold underline">
                <Link href={prefix + (kind === "privacy" ? "/contact?topic=privacy" : "/contact")}>{ar ? "تواصل معنا" : "Contact AGD"}</Link>
                <Link href={prefix + (kind === "terms" ? "/privacy" : "/terms")}>{policies[kind === "terms" ? "privacy" : "terms"][locale].title}</Link>
                <Link href={prefix + "/signup"}>{ar ? "إنشاء حساب" : "Sign up"}</Link>
            </nav>
        </article>
    </main>;
}
