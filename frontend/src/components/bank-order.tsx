"use client";
import {useEffect,useState} from "react";
import { BILLING_PLANS } from "@/lib/billing/plans";

type Transfer={ref:string;amount:number;expires:number;reported:boolean;bank:null|{iban:string;beneficiary:string}};
export function BankOrder({ar,onPaid}:{ar:boolean;onPaid:()=>void}){
  const tr=(arabic:string,en:string)=>ar?arabic:en;
  const [order,setOrder]=useState<Transfer|null>(null);
  const [busy,setBusy]=useState(false);
  const [msg,setMessage]=useState("");
  const [visible,setVisible]=useState(true);
  useEffect(()=>{
    const hide=()=>setVisible(!document.hidden);
    document.addEventListener("visibilitychange",hide);
    return ()=>document.removeEventListener("visibilitychange",hide);
  },[]);
  useEffect(()=>{
    if(!order?.bank)return;
    const timer=setTimeout(()=>setOrder({...order,bank:null}),Math.max(0,order.expires-Date.now()));
    return ()=>clearTimeout(timer);
  },[order]);
  async function act(action:string,plan?:string){
    if(busy)return;
    setBusy(true);setMessage("");
    try{
      const r=await fetch("/api/billing/bank",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,plan,ref:order?.ref})});
      if(!r.ok)throw Error();
      const x=await r.json();
      if(x.paid){setOrder(null);onPaid()}
      else if(x.closed||x.empty)setOrder(null);
      else if(x.waiting&&order)setOrder({...order,bank:null,reported:true});
      else setOrder(x);
    }catch{setMessage(tr("تعذر إتمام الطلب. تحقق من الفواتير المفتوحة قبل الدفع. لا تكرر التحويل.","Check pending invoices before retrying. Do not pay twice."))}
    finally{setBusy(false)}
  }
  useEffect(()=>{void act("resume")},[]); // Load only the authenticated account's open order.
  async function copy(value:string){
    try{await navigator.clipboard.writeText(value);setMessage(tr("تم النسخ","Copied"))}
    catch{setMessage(tr("انسخ النص يدويًا","Select and copy manually"))}
  }
  return <section className="rounded-2xl border bg-white p-5 space-y-3">
    <h2 className="text-xl font-bold">{tr("تحويل مصرف الراجحي","Al Rajhi transfer")}</h2>
    {!order?<><p>{tr("اشتراك شهر واحد دون خصم تلقائي. يبدأ بعد التحقق من الإيداع.","One month per verified transfer. No automatic debits.")}</p>
      <div className="flex flex-wrap gap-2">{(["business","founder_pro"] as const).map(id=>
        <button key={id} className="action-outline" disabled={busy} onClick={()=>act("open",id)}>{ar?BILLING_PLANS[id].descriptionAr:BILLING_PLANS[id].descriptionEn} · SAR {BILLING_PLANS[id].amountHalalas/100}</button>)}</div></>:<>
      <p><bdi dir="ltr" className="break-all">{order.ref} · SAR {(order.amount/100).toFixed(2)}</bdi></p>
      {order.reported?<><p>{tr("بانتظار مطابقة الإيداع. لا تدفع مرة أخرى. بعد الموافقة اضغط للتحقق والتفعيل.","Awaiting review. Do not pay again. Check here to activate after approval.")}</p>
        <button className="action-primary" disabled={busy} onClick={()=>act("check")}>{tr("التحقق والتفعيل","Check and activate")}</button></>:<>
        {visible&&order.bank?<><p>{order.bank.beneficiary}</p>
          <bdi dir="ltr" className="break-all">{order.bank.iban}</bdi>
          <p>{tr("ضع المرجع وحده في الوصف. حوّل قبل (بتوقيت الرياض)","Use just the reference in the description. Pay before (Riyadh)")} <bdi>{new Date(order.expires).toLocaleString(ar?"ar-SA-u-ca-gregory":"en-GB",{timeZone:"Asia/Riyadh"})}</bdi></p>
          <div className="flex gap-2 flex-wrap">{[[tr("نسخ الآيبان","Copy IBAN"),order.bank.iban],[tr("نسخ المرجع","Copy reference"),order.ref],[tr("نسخ المبلغ","Copy amount"),(order.amount/100).toFixed(2)]].map(([label,value])=><button className="action-outline" key={label} onClick={()=>copy(value)}>{label}</button>)}</div></>:<p>{tr("لا تدفع الآن. إن دفعت فأبلغنا أدناه.","Do not transfer now. Report an earlier payment below.")}</p>}
        <div className="flex gap-2 flex-wrap"><button className="action-primary" disabled={busy} onClick={()=>act("report")}>{tr("أبلغ عن التحويل للمراجعة","Report transfer for review")}</button>
        <button className="action-outline" disabled={busy} onClick={()=>act("cancel")}>{tr("لم أدفع، ألغِ الطلب","Cancel unpaid request")}</button></div>
      </>}
    </>}
    <p role="status">{msg}</p>
  </section>;
}
