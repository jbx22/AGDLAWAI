export function renewalPath(tier: string, english: boolean) {
    const plan = tier === "Business" ? "business" : tier === "Founder Pro" ? "founder_pro" : null;
    return plan ? (english ? "/en" : "") + "/subscription?plan=" + plan : null;
}

export function termDate(end: Date, english: boolean) {
    return end.toLocaleString(english ? "en-GB" : "ar-SA", {
        timeZone: "Asia/Riyadh", calendar: "gregory", numberingSystem: "latn",
        day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
    });
}

export function renewalMessage(tier: string, end: Date, days: number) {
    if (!renewalPath(tier, true)) throw new Error("Unsupported renewal tier");
    const ar = tier === "Business" ? "الأعمال" : "المؤسس الاحترافية";
    const enDate = termDate(end, true);
    const arDate = termDate(end, false);
    const base = "https://agdlawai.com";
    const enUrl = base + renewalPath(tier, true);
    const arUrl = base + renewalPath(tier, false);
    const arabic = days === 0
        ? `انتهى اشتراكك في باقة ${ar} في ${arDate} بتوقيت الرياض. عدت إلى باقة المستكشف المجانية التي تشمل طلبين للذكاء الاصطناعي شهرياً. يمكنك تجديد اشتراكك في أي وقت.`
        : `ينتهي اشتراكك في باقة ${ar} في ${arDate} بتوقيت الرياض. جدّد اشتراكك للاحتفاظ بباقتك، وإلا ستعود تلقائياً إلى باقة المستكشف المجانية بطلبين شهرياً.`;
    const english = days === 0
        ? `Your ${tier} subscription expired on ${enDate} (Riyadh time). You’re back on free Explorer with 2 AI requests per month. You can renew at any time.`
        : `Your ${tier} subscription ends on ${enDate} (Riyadh time). Renew to keep your plan. Otherwise, you’ll return to free Explorer with 2 AI requests per month.`;
    const style = "display:inline-block;padding:14px 22px;border-radius:14px;background:#275c45;color:white;text-decoration:none;font-weight:bold";
    return {
        subject: days === 0 ? `AGD LAW AI | انتهى اشتراكك في باقة ${ar} · Your ${tier} subscription expired`
            : days === 1 ? `AGD LAW AI | آخر 24 ساعة لتجديد باقة ${ar} · ${tier} ends within 24 hours`
            : `AGD LAW AI | تذكير بتجديد باقة ${ar} · ${tier} expires in 7 days`,
        text: `${arabic}\nتجديد الاشتراك ${arUrl}\n\n${english}\nRenew ${enUrl}`,
        html: `<div style="max-width:560px;margin:auto;padding:24px;background:#f8f6ee;color:#143e32;font:16px/1.7 Arial,sans-serif">
          <strong>AGD LAW AI</strong>
          <div dir="rtl" lang="ar"><p>${arabic}</p><a style="${style}" href="${arUrl}">تجديد الاشتراك</a></div>
          <div dir="ltr" lang="en"><p>${english}</p><a style="${style}" href="${enUrl}">Renew</a></div>
        </div>`,
    };
}
