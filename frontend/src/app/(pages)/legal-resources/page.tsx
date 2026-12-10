"use client";
import { useEffect, useState } from "react";
import { useUserProfile } from "@/contexts/UserProfileContext";
import { Wg3Handoff } from "./Wg3Handoff";
import { TamPdfTools } from "@/app/components/shared/TamPdfTools";
import { searchSaudiLegalSources } from "@/lib/legal/saudiSources";

const sources = [
  { title: "الأنظمة واللوائح السعودية", english: "Saudi laws and regulations", href: "https://my.gov.sa/en/rules", detail: "البوابة الوطنية — فهرس الأنظمة حسب الجهة والموضوع" },
  { title: "دليل المحامين الممارسين", english: "Ministry of Justice lawyer directory", href: "https://najiz.sa/applications/lawyers/LawyersInquire", detail: "ناجز — البحث عن المحامين والتحقق من الترخيص" },
  { title: "دليل الهيئة السعودية للمحامين", english: "Saudi Bar Association directory", href: "https://eservice.sba.gov.sa/en/lawyers", detail: "التحقق من بيانات العضوية والترخيص" },
];
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
export default function LegalResourcesPage() {
  const { profile } = useUserProfile();
  // A signed-in dashboard can mount this scroll container after the browser handles the fragment.
  useEffect(() => {
    setLegalQuery(new URLSearchParams(window.location.search).get("q")?.slice(0, 180) ?? "");
    const section = document.getElementById(window.location.hash.slice(1));
    section?.scrollIntoView({ block: "start" });
  }, []);
  const [trialEnabled, setTrialEnabled] = useState(false);
  const [trialCode, setTrialCode] = useState("");
  const [trialSent, setTrialSent] = useState(false);
  const [trialBusy, setTrialBusy] = useState(false);
  const [trialMessage, setTrialMessage] = useState("");
  useEffect(() => {
    fetch("/api/billing/trial", { cache: "no-store" }).then(r => r.json()).then(d => setTrialEnabled(d.enabled === true)).catch(() => {});
  }, []);
  async function trial(action: "send" | "verify") {
    setTrialBusy(true); setTrialMessage("");
    try {
      const res = await fetch("/api/billing/trial", { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({action, code: trialCode}) });
      if (!res.ok) throw new Error("تعذر التحقق. تحقق من الرمز أو حاول لاحقاً.");
      if (action === "send") { setTrialSent(true); setTrialMessage("تم إرسال طلب رمز التحقق إلى بريد حسابك."); }
      else { setTrialEnabled(false); setTrialMessage("تم تفعيل باقة المستكشف. أعد تحميل الصفحة لتحديث الرصيد."); }
    } catch (e) { setTrialMessage(e instanceof Error ? e.message : "تعذر التحقق."); }
    finally { setTrialBusy(false); }
  }
  const [legalQuery, setLegalQuery] = useState("");
  const laws = searchSaudiLegalSources(legalQuery);
  const [date, setDate] = useState("");
  const [lead, setLead] = useState(7);
  const [saved, setSaved] = useState(false);
  const [mailAvailable, setMailAvailable] = useState(false);
  const [mailStatus, setMailStatus] = useState("");
  const [pendingReminders, setPendingReminders] = useState<{ id: string; deadline: string; notifyAt: string }[]>([]);

  useEffect(() => {
    if (!profile) {
      setMailAvailable(false);
      setPendingReminders([]);
      return;
    }
    const controller = new AbortController();
    fetch("/api/contract-reminders", { cache: "no-store", signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(payload => {
        setMailAvailable(payload?.enabled === true && payload?.verified === true);
        setPendingReminders(payload?.reminders ?? []);
      }).catch(() => {});
    return () => controller.abort();
  }, [profile]);

  async function emailReminder(id?: string) {
    setMailStatus("");
    try {
      const response = await fetch("/api/contract-reminders" + (id ? "?id=" + encodeURIComponent(id) : ""), id
        ? { method: "DELETE" }
        : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ deadline: date, leadDays: lead }) });
      if (!response.ok) throw new Error("تعذر تحديث التذكير. تحقق من الموعد وحاول مرة أخرى.");
      if (id) setPendingReminders(current => current.filter(reminder => reminder.id !== id));
      else {
        const latest = await fetch("/api/contract-reminders", { cache: "no-store" });
        if (latest.ok) setPendingReminders((await latest.json()).reminders ?? []);
      }
      setMailStatus(id ? "تم إلغاء التذكير." : "تم جدولة التذكير على بريد حسابك.");
    } catch (error) {
      setMailStatus(error instanceof Error ? error.message : "تعذر تحديث التذكير.");
    }
  }
  function exportReminder() {
    if (!datePattern.test(date)) return;
    const day = date.replaceAll("-", "");
    const end = new Date(date + "T00:00:00Z");
    if (Number.isNaN(end.getTime())) return;
    end.setUTCDate(end.getUTCDate() + 1);
    const next = end.toISOString().slice(0, 10).replaceAll("-", "");
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
    const ics = ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//AGD LAW AI//Contract Reminder//EN","BEGIN:VEVENT",
      "UID:"+crypto.randomUUID()+"@agdlawai.com","DTSTAMP:"+stamp,"DTSTART;VALUE=DATE:"+day,
      "DTEND;VALUE=DATE:"+next,"SUMMARY:Contract deadline / موعد عقد","CLASS:PRIVATE","BEGIN:VALARM",
      "TRIGGER:-P"+lead+"D","ACTION:DISPLAY","DESCRIPTION:Review contract deadline","END:VALARM","END:VEVENT","END:VCALENDAR",""].join("\r\n");
    const url = URL.createObjectURL(new Blob([ics], {type:"text/calendar;charset=utf-8"}));
    const link = document.createElement("a");
    link.href = url; link.download = "agd-contract-deadline.ics"; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setSaved(true);
  }
  return <div dir="rtl" className="h-full overflow-auto bg-paper p-4 md:p-8">
    <div className="mx-auto max-w-4xl space-y-6">
      <header><h1 className="text-2xl font-bold text-forest">المصادر القانونية ومواعيد العقود</h1>
      <p className="mt-2 text-sm text-gray-600">Legal resources and contract deadlines</p></header>
      {(trialEnabled && profile?.tier === "Free") && <section id="explorer-trial" className="rounded-xl border bg-white p-5"><h2 className="text-lg font-bold">تفعيل باقة المستكشف المجانية</h2><p className="mt-2 text-sm">خمسة طلبات ذكاء اصطناعي شهرياً بعد التحقق من بريد حسابك. لا يلزم الدفع.</p>
        <button type="button" disabled={trialBusy} onClick={()=>trial("send")} className="mt-3 min-h-12 rounded-lg border px-4">إرسال رمز التحقق</button>
        {trialSent && <div className="mt-3 flex flex-wrap gap-2"><input aria-label="رمز التحقق" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={trialCode} onChange={e=>setTrialCode(e.target.value)} className="min-h-12 rounded-lg border px-3" /><button type="button" disabled={trialBusy || !/^\d{6}$/.test(trialCode)} onClick={()=>trial("verify")} className="min-h-12 rounded-lg bg-forest px-4 text-white disabled:opacity-50">تفعيل</button></div>}
      </section>}
      {trialMessage && <p role="status" className="rounded-lg border bg-white p-3 text-sm">{trialMessage}</p>}
      <section className="rounded-xl border bg-white p-5"><h2 id="saudi-sources" tabIndex={-1} className="scroll-mt-4 text-lg font-bold">المصادر الرسمية السعودية</h2>
        <p className="mt-2 text-sm text-gray-600">ابحث في الفهرس عن النظام أو الموضوع، ثم راجع النص الرسمي وآخر تعديلاته.</p>
        <label htmlFor="law-search" className="mt-4 block text-sm font-medium">البحث في فهرس الأنظمة</label>
        <input id="law-search" type="search" value={legalQuery} onChange={event => setLegalQuery(event.target.value)}
          placeholder="مثال: التوقيع الإلكتروني" className="mt-2 min-h-12 w-full rounded-lg border p-3" />
        {laws.length === 0 && <p role="status" className="mt-3 text-sm text-gray-600">لا توجد نتائج في الفهرس الحالي.</p>}
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {laws.map(law => (
            <li key={law.href} className="rounded-lg border p-4">
              <a href={law.href} target="_blank" rel="noopener noreferrer" className="font-semibold underline">{law.name}</a>
              <p className="mt-1 text-sm text-gray-600">المواد المفهرسة {law.references.map(reference => reference.article).join("، ")}</p>
              <p className="mt-1 text-sm text-gray-600">آخر مراجعة للمصدر <bdi>{law.verifiedOn}</bdi></p>
            </li>
          ))}
        </ul>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">{sources.map(s=><a key={s.href} href={s.href} target="_blank" rel="noopener noreferrer" className="rounded-lg border p-4 hover:border-sage"><strong>{s.title}</strong><span className="block text-sm text-gray-600" dir="ltr">{s.english}</span><p className="mt-2 text-sm">{s.detail}</p></a>)}</div>
      </section>
      <section className="rounded-xl border bg-white p-5"><h2 id="contract-deadline" tabIndex={-1} className="scroll-mt-4 text-lg font-bold">تذكير بموعد عقد</h2>
        <p className="mt-2 text-sm text-gray-600">أدخل الموعد الذي تحققت منه. نزّل ملف التقويم واستورده في تقويمك لتفعيل التذكير. لا تُرسل بيانات العقد إلى أي جهة.</p>
        <label className="mt-4 block text-sm font-medium" htmlFor="deadline">تاريخ الموعد</label>
        <input id="deadline" type="date" value={date} onChange={e=>{setDate(e.target.value);setSaved(false);}} className="mt-2 min-h-12 w-full rounded-lg border p-3" />
        <label className="mt-4 block text-sm font-medium" htmlFor="lead">التذكير قبل الموعد</label>
        <select id="lead" value={lead} onChange={e=>{setLead(Number(e.target.value));setSaved(false);}} className="mt-2 min-h-12 w-full rounded-lg border p-3">{[1,3,7,14,30].map(n=><option key={n} value={n}>{n} أيام</option>)}</select>
        <button type="button" disabled={!datePattern.test(date)} onClick={exportReminder} className="mt-4 min-h-12 w-full rounded-lg bg-forest px-4 text-white disabled:opacity-40">تنزيل ملف التقويم</button>
        {saved && <p role="status" className="mt-3 text-sm text-green-700">تم إنشاء ملف التقويم. يجب استيراده والتحقق من التنبيه في تطبيق التقويم.</p>}
        {mailAvailable && <button type="button" disabled={!datePattern.test(date)} onClick={() => void emailReminder()}
          className="mt-2 min-h-12 w-full rounded-lg border px-4 disabled:opacity-50">جدولة تذكير إلى بريدي</button>}
        {pendingReminders.map(reminder => <div key={reminder.id} className="mt-3 flex items-center justify-between gap-3 rounded-lg border p-3">
          <span>موعد العقد <bdi>{reminder.deadline}</bdi></span>
          <button type="button" onClick={() => void emailReminder(reminder.id)} className="min-h-11 rounded-lg border px-3">إلغاء التذكير</button>
        </div>)}
        {mailStatus && <p role="status" className="mt-3 text-sm">{mailStatus}</p>}

      </section>
      <section className="rounded-xl border bg-white p-5"><h2 id="licensed-lawyer" tabIndex={-1} className="scroll-mt-4 text-lg font-bold">مراجعة محامٍ مرخص</h2><p className="mt-2 text-sm text-gray-600">اختر محامياً وتحقق من ترخيصه عبر ناجز. لا نقدم حالياً خدمة حجز مدفوعة أو مشاركة تلقائية للمستندات.</p><a href={sources[1].href} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-12 items-center rounded-lg border px-4 font-bold">البحث عن محامٍ مرخص</a></section>
      <section className="rounded-xl border bg-white p-5" aria-labelledby="tam-pdf">
        <h2 id="tam-pdf" className="text-lg font-bold">أدوات تام PDF للعقود</h2>
        <TamPdfTools />
      </section>
      <Wg3Handoff />
    </div>
  </div>
}
