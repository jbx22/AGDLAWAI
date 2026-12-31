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
                ["Who we are and how to contact us", "AGD LAW AI operates agdlawai.com. Use the privacy contact link below to reach the operator in Saudi Arabia for questions or requests. Do not send passwords, payment details or full confidential documents in your first message."],
                ["Account and technical information", "We collect your email, account identifier, name and organization you provide, password hash or Google account identifier, verification and session information, and account activity. Site infrastructure may process network and device information for delivery, security and troubleshooting. We use these to authenticate you, protect accounts and provide your workspace."],
                ["Documents and AI", "We process uploaded files, extracted text, drafts, prompts, conversations, review results, reminders and model preferences to deliver the tools you use. Workspace files and results are stored in private server storage and the configured database or private Cloudflare object storage. Relevant content is sent to the selected AI provider when you request analysis; depending on the selected model this may include OpenAI, Anthropic, Google or OpenRouter. Your own provider keys, if supplied, are stored encrypted. This demo service is not intended for sensitive or confidential documents. Only upload material you have permission to process; remove unnecessary personal information."],
                ["Other services and sharing", "Google provides sign-in and optional Drive selection. Drive import processes selected files. TamPDF may process PDFs when you choose that tool. WG3 is a separate signing service and receives documents only when you choose to hand them off. You may share projects with designated collaborators. Hosting, email delivery (configured SMTP or Resend), storage and AI providers process information needed for those tasks and may process information outside Saudi Arabia; provider terms and applicable safeguards govern transfers. We do not claim these providers have a zero-retention configuration."],
                ["Payments and support", "Moyasar processes hosted checkout using invoice, amount and account references; AGD keeps subscription and settlement records, not payment card details. We use inquiries and delivery information to respond to you and maintain service and security."],
                ["Retention and account deletion", "We retain workspace data while it is needed for your account. You can request authenticated account deletion here or from Account settings. Verification confirms mailbox ownership; the account is then restricted while erasure is processed. Private workspace files, account profile, chats, saved workflows, API keys and credentials are removed. Shared content, administrator accounts and unresolved payments may need review to avoid erasing another person's information or interfering with legitimate billing. We detach necessary invoice facts, including invoice ID, amount, plan and date, for accounting and legally required retention; these are not retained as an active profile. Legal obligations or a pending judicial matter may require specific records for the applicable period. Backup copies are restricted until replaced under backup retention; copies sent to another party or connected services are not automatically removed by deleting AGD. Contact us to request erasure from relevant processors and ask about any applicable retention."],
                ["Your privacy rights", "You may request information about processing, access, a copy, correction, or deletion of your personal data, and withdraw consent where processing is based on consent. We process information to supply requested services, meet applicable obligations, protect security and fulfill authorized requests. Use the contact link below if you cannot sign in or wish to raise a concern. We may verify identity to protect your information. You may also submit a complaint to the competent Saudi data protection authority."],
            ],
        },
        ar: {
            title:"سياسة الخصوصية",
            sections:[
                ["من نحن وكيفية التواصل", "تدير AGD LAW AI موقع agdlawai.com. استخدم رابط التواصل بشأن الخصوصية أدناه للتواصل مع مشغل الخدمة في المملكة العربية السعودية. لا ترسل كلمات المرور أو تفاصيل البطاقات أو المستندات السرية الكاملة في رسالتك الأولى."],
                ["بيانات الحساب والبيانات التقنية", "نجمع بريدك الإلكتروني ومعرّف الحساب والاسم والمنشأة التي تقدمها وتجزئة كلمة المرور أو معرّف Google وبيانات التحقق والجلسة ونشاط الحساب. قد تعالج البنية التحتية معلومات الشبكة والجهاز لتقديم الخدمة والأمان وحل المشكلات. نستخدمها للتحقق من الهوية وحماية الحساب وتقديم مساحة العمل."],
                ["المستندات والذكاء الاصطناعي", "نعالج الملفات المرفوعة والنصوص المستخرجة والمسودات والتعليمات والمحادثات ونتائج المراجعة والتذكيرات وتفضيلات النماذج لتقديم الأدوات المطلوبة. نخزن ملفات ونتائج مساحة العمل في التخزين الخاص بالخادم وقاعدة البيانات أو التخزين الخاص لدى Cloudflare وفق الإعدادات. عند طلب تحليل، يرسل المحتوى اللازم إلى مزود النموذج المختار، وقد يكون OpenAI أو Anthropic أو Google أو OpenRouter. تحفظ مفاتيح المزود الخاصة بك مشفرة إن قدمتها. هذه الخدمة التجريبية غير مخصصة للمستندات الحساسة أو السرية. لا ترفع إلا المواد المصرح لك بمعالجتها واحذف المعلومات الشخصية غير اللازمة."],
                ["الخدمات الأخرى والمشاركة", "توفر Google تسجيل الدخول واختيار الملفات من Drive اختيارياً. يعالج الاستيراد الملفات المحددة، وقد تعالج TamPDF ملفات PDF عند اختيارها. WG3 خدمة توقيع مستقلة تتلقى المستند عند اختيار إرساله إليها. يمكنك مشاركة المشاريع مع متعاونين محددين. يعالج مزودو الاستضافة والبريد (SMTP أو Resend) والتخزين والذكاء الاصطناعي المعلومات اللازمة وقد يعالجونها خارج المملكة؛ تخضع عمليات النقل لشروط المزود والضمانات المعمول بها. لا ندعي أن جميع المزودين يعملون دون احتفاظ بالبيانات."],
                ["الدفع والدعم", "يعالج Moyasar الدفع المستضاف باستخدام بيانات الفاتورة والمبلغ ومرجع الحساب. تحتفظ AGD بسجلات الاشتراك والتسوية لا ببيانات البطاقة. نستخدم بيانات الاستفسارات والتسليم للرد عليك وحماية الخدمة وصيانتها."],
                ["الاحتفاظ والحذف", "نحتفظ ببيانات مساحة العمل ما دامت لازمة لحسابك. يمكنك طلب حذف الحساب هنا أو من إعدادات الحساب. يثبت التحقق ملكية البريد ثم يقيد الحساب أثناء معالجة الحذف. تزال ملفات مساحة العمل الخاصة والملف الشخصي والمحادثات والإجراءات المحفوظة والمفاتيح وبيانات الدخول. قد تتطلب المحتويات المشتركة وحسابات المسؤولين والمدفوعات المعلقة مراجعة لتجنب حذف بيانات الغير أو التأثير على تسوية صحيحة. نفصل حقائق الفواتير الضرورية مثل رقم الفاتورة والمبلغ والخطة والتاريخ لأغراض المحاسبة والاحتفاظ النظامي، ولا تبقى كملف حساب نشط. قد يوجب النظام أو دعوى قضائية معلقة الاحتفاظ بسجلات محددة للمدة اللازمة. تقيد النسخ الاحتياطية حتى استبدالها وفق سياسة النسخ. لا يؤدي حذف AGD تلقائياً إلى إزالة النسخ المرسلة إلى أطراف أخرى أو خدمات متصلة. تواصل معنا لطلب الحذف لدى المعالجين المعنيين والاستفسار عن مدة الاحتفاظ."],
                ["حقوق الخصوصية", "يمكنك طلب المعلومات حول المعالجة والوصول إلى بياناتك والحصول على نسخة منها وتصحيحها أو حذفها، وسحب الموافقة حيث تعتمد المعالجة عليها. نعالج المعلومات لتوفير الخدمة المطلوبة والوفاء بالالتزامات وحماية الأمان وتنفيذ الطلبات المصرح بها. استخدم رابط التواصل أدناه إذا تعذر تسجيل الدخول أو أردت تقديم شكوى. قد نتحقق من هويتك لحماية بياناتك. ويمكنك كذلك رفع شكوى للجهة السعودية المختصة بحماية البيانات."],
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
            <p className="mt-3 text-sm text-muted-foreground">{ar ? "آخر تحديث في 31 ديسمبر 2026" : "Updated 31 December 2026"}</p>
            {page.sections.map(([title, body]) => <section key={title} className="mt-7 border-t pt-5">
                <h2 className="text-xl font-bold">{title}</h2><p className="mt-2 leading-8">{body}</p>
            </section>)}
            <nav className="mt-7 flex flex-wrap items-center gap-5 border-t pt-5 text-sm font-bold underline">
                <Link href={prefix + (kind === "privacy" ? "/contact?topic=privacy" : "/contact")}>{ar ? "تواصل معنا" : "Contact AGD"}</Link>
                <Link href={prefix + (kind === "terms" ? "/privacy" : "/terms")}>{policies[kind === "terms" ? "privacy" : "terms"][locale].title}</Link>
                {kind === "privacy" && <Link href={prefix + "/account-deletion"}>{ar ? "حذف الحساب" : "Delete your account"}</Link>}
                <Link href={prefix + "/signup"}>{ar ? "إنشاء حساب" : "Sign up"}</Link>
            </nav>
        </article>
    </main>;
}
