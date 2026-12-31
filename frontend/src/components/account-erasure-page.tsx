"use client";

import Link from "next/link";
import { useState } from "react";
import { useSession } from "next-auth/react";
import { SiteLogo } from "@/components/site-logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const copy = {
 en: {
 title:"Delete your AGD LAW AI account", explain:"Deleting your account permanently removes your profile, sign-in, private workspace documents, chats, saved workflows and API keys. Save what you need first. Your access ends after verified confirmation. Paid subscriptions renew manually; deletion ends access and is not a refund request. Do not pay an old checkout link.",
 details:"We start erasure after a 30-minute safety period. Shared content, administrator accounts or unresolved payments may require support review before completion. Only necessary accounting records, legally required records, copies retained by other parties, and backup copies awaiting scheduled replacement may remain. Read the privacy policy for details.",
 sign:"Sign in to verify your identity", send:"Send deletion verification code", code:"Six-digit code", confirm:"I understand that deletion is permanent, and I want to delete my account.", submit:"Confirm account deletion", receipt:"Save this private receipt to check progress. Do not share it except with AGD support.", status:"Check deletion status", pending:"Request verified. Erasure is pending; it is not yet complete.", review:"Request verified. Support review is required before erasure is complete.", done:"Your active account and eligible workspace data have been erased.", invalid:"Unable to complete this step. Check your code or receipt, try again, or contact support.", support:"Cannot sign in? Contact AGD privacy support", policy:"Privacy policy", sent:"Check your registered email for the code.",
 },
 ar: {
 title:"حذف حسابك في AGD LAW AI", explain:"يؤدي حذف الحساب إلى إزالة ملفك الشخصي وبيانات الدخول ومستندات مساحة العمل الخاصة والمحادثات والإجراءات المحفوظة ومفاتيح API نهائياً. احفظ ما تحتاج إليه أولاً. ينتهي الوصول بعد تأكيد الطلب. تجدد الاشتراكات المدفوعة يدوياً، والحذف ينهي الوصول ولا يمثل طلب استرداد. لا تستخدم رابط دفع سابقاً.",
 details:"نبدأ الحذف بعد فترة أمان مدتها 30 دقيقة. قد تحتاج المحتويات المشتركة وحسابات المسؤولين والمدفوعات غير المحسومة إلى مراجعة الدعم قبل إتمام الحذف. قد تبقى فقط السجلات المحاسبية اللازمة والسجلات الواجب حفظها قانوناً والنسخ لدى الأطراف الأخرى والنسخ الاحتياطية حتى استبدالها. التفاصيل في سياسة الخصوصية.",
 sign:"سجل الدخول لإثبات هويتك", send:"إرسال رمز تأكيد الحذف", code:"رمز من ستة أرقام", confirm:"أفهم أن الحذف نهائي وأرغب في حذف حسابي.", submit:"تأكيد حذف الحساب", receipt:"احفظ إيصال الطلب الخاص لمتابعة حالة الحذف، ولا تشاركه إلا مع دعم AGD.", status:"متابعة حالة الحذف", pending:"تم التحقق من الطلب. الحذف قيد التنفيذ ولم يكتمل بعد.", review:"تم التحقق من الطلب. يلزم مراجعة الدعم قبل إتمام الحذف.", done:"تم حذف حسابك النشط وبيانات مساحة العمل المؤهلة للحذف.", invalid:"تعذر إتمام هذه الخطوة. تحقق من الرمز أو الإيصال وحاول مجدداً أو تواصل مع الدعم.", support:"لا تستطيع تسجيل الدخول؟ تواصل مع دعم الخصوصية", policy:"سياسة الخصوصية",sent:"تحقق من بريدك المسجل للحصول على الرمز.",
 },
};
export function AccountErasurePage({locale}:{locale:"ar"|"en"}) {
 const ar=locale==="ar", t=copy[locale], prefix=ar?"":"/en";
 const {data:session,status}=useSession();
 const [receipt,setReceipt]=useState(""),[code,setCode]=useState(""),[confirmed,setConfirmed]=useState(false),[sent,setSent]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[submitted,setSubmitted]=useState(false),[check,setCheck]=useState("");
 async function request(action:string) {
   setBusy(true);setMessage("");
   try {
     const response=await fetch("/api/user/account",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,receipt:action==="status"?check:receipt,code,confirm:confirmed})});
     const data=await response.json();
     if(!response.ok) throw Error("Request failed");
     if(action==="send"){setReceipt(data.receipt);setCheck(data.receipt);setSent(true);setMessage(t.sent);}
     else { if(action==="confirm"){setSubmitted(true);setCode("");}
       setMessage(data.status==="complete"?t.done:data.status==="review"?(t.review+(data.reviewAt?" "+new Date(data.reviewAt).toLocaleDateString(locale):"")):t.pending);
     }
   } catch {setMessage(t.invalid);}
   finally {setBusy(false);}
 }
 return <main className="policy-page min-h-dvh bg-background" dir={ar?"rtl":"ltr"} lang={locale}>
  <header className="border-b bg-white"><div className="public-bar mx-auto max-w-4xl"><SiteLogo size="sm" asLink href={prefix||"/"}/><Link className="action-outline" href={ar?"/en/account-deletion":"/account-deletion"}>{ar?"English":"العربية"}</Link></div></header>
  <article className="mx-auto max-w-3xl px-5 py-10 md:py-16 space-y-6">
   <h1 className="text-4xl font-extrabold">{t.title}</h1><p className="leading-8">{t.explain}</p><p className="leading-8">{t.details}</p>
   {status!=="loading" && !session?.user?.id && !submitted && <Link className="action-outline inline-block" href={prefix+"/login?callbackUrl="+encodeURIComponent(prefix+"/account-deletion")}>{t.sign}</Link>}
   {session?.user?.id && !submitted && <section className="border rounded-lg p-4 space-y-4">
      <p>{session.user.email}</p>
      <Button type="button" disabled={busy} variant="outline" onClick={()=>void request("send")}>{t.send}</Button>
      {sent && <><label className="block">{t.code}<Input autoComplete="one-time-code" inputMode="numeric" value={code} maxLength={6} onChange={e=>setCode(e.target.value.replace(/[^0-9]/g,""))}/></label>
       <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>{t.confirm}</label>
       <Button variant="destructive" disabled={busy||!confirmed||code.length!==6} onClick={()=>void request("confirm")}>{t.submit}</Button></>}
   </section>}
   {submitted && <section className="border rounded-lg p-4 space-y-2"><p>{t.receipt}</p><Input readOnly dir="ltr" value={receipt} onFocus={e=>e.target.select()}/></section>}
   <section className="border rounded-lg p-4 space-y-3"><label className="block">{t.receipt}<Input dir="ltr" value={check} onChange={e=>setCheck(e.target.value.trim())}/></label><Button variant="outline" disabled={busy||check.length!==43} onClick={()=>void request("status")}>{t.status}</Button></section>
   {message && <p role="status" className="border rounded-lg p-4">{message}</p>}
   <nav className="flex flex-wrap gap-5 text-sm font-bold underline"><Link href={prefix+"/privacy"}>{t.policy}</Link><Link href={prefix+"/contact?topic=privacy"}>{t.support}</Link></nav>
  </article>
 </main>;
}
