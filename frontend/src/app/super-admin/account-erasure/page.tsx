"use client";
import {useState,useEffect} from "react";
import Link from "next/link";
import {Button} from "@/components/ui/button";
type Item={user_id:string;email:string|null;status:string;reason:string|null;verified_at:string;review_at:string|null;review_basis:string|null};
export default function ErasureReview(){
 type Checkout={id:string;user_id:string;invoice_id:string|null};
 type Invoice={invoice_id:string;amount_cents:number;currency:string;needs_reconciliation:boolean};
 const [checkouts,setCheckouts]=useState<Checkout[]>([]),[invoices,setInvoices]=useState<Invoice[]>([]);
 const [items,setItems]=useState<Item[]>([]),[message,setMessage]=useState("");
 async function load(){const r=await fetch("/api/admin/account-erasure",{cache:"no-store"});if(!r.ok){setMessage("Unable to load verified requests.");return;}const data=await r.json();setItems(data.requests);setCheckouts(data.checkouts);setInvoices(data.invoices);}
 useEffect(()=>{void load();},[]);
 async function act(id:string,action:"hold"|"retry"|"handover"|"retire"|"close_checkout",attemptId?:string){
  if(!window.confirm(action==="hold"?"Place this verified request on legal review hold?":"Confirm that the legal, payment and shared ownership review is resolved. Re-run the automatic eligibility checks?"))return;
  const basis=window.prompt(action==="retire"?"Confirm backup expiry or secured replay evidence and give the reference.":action==="close_checkout"?"Confirm that provider inspection proved this invoice canceled, expired or never created; provide the billing evidence reference.":action==="handover"?"Record requester consent and specific handover steps (no sensitive document contents).":"Record the specific lawful basis or review resolution (no sensitive document contents).");
  if(!basis)return;
  const date=(action==="retry"||action==="retire"||action==="close_checkout")?null:window.prompt("Next review date (YYYY-MM-DD, within 30 days):");
  if((action==="hold"||action==="handover")&&!date)return;
  const r=await fetch("/api/admin/account-erasure",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({userId:id,action,basis,reviewAt:date,attemptId})});
  setMessage(r.ok?"Review updated.":"Review could not be updated.");await load();
 }
 return <div className="p-5 max-w-3xl mx-auto space-y-4"><Link href="/super-admin" className="underline">Back to Super Admin</Link><h1 className="text-2xl font-bold">Verified account deletion requests</h1><p className="text-sm">This list contains requests awaiting erasure or review. Resolve lawful retention and third-party ownership before retry. Retry never bypasses automated safety checks.</p><p role="status">{message}</p>{items.map(r=><section key={r.user_id} className="border rounded-lg p-4 space-y-3"><p>{r.email??"Completed deletion: backup replay review due"}</p><p>{r.status} · {r.reason??"queued"} {r.review_at&&(" · Review "+new Date(r.review_at).toLocaleDateString())}</p>{r.review_basis&&<p className="text-sm">{r.review_basis}</p>}<div className="flex flex-wrap gap-2">{r.status==="complete"?<Button variant="outline" onClick={()=>void act(r.user_id,"retire")}>Retire replay record after backup verification</Button>:r.status==="queued"?<Button variant="outline" onClick={()=>void act(r.user_id,"hold")}>Legal review hold</Button>:<><Button variant="outline" onClick={()=>void act(r.user_id,"retry")}>Retry after review</Button>{r.reason==="shared_content"&&<Button variant="outline" onClick={()=>void act(r.user_id,"handover")}>Temporary handover access</Button>}</>}</div>{checkouts.filter(c=>c.user_id===r.user_id).map(c=><div key={c.id} className="border-t pt-2 text-sm">Checkout {c.invoice_id??c.id} <Button variant="outline" onClick={()=>void act(r.user_id,"close_checkout",c.id)}>Close after provider verification</Button></div>)}</section>)}{invoices.length>0&&<section className="space-y-3 border rounded-lg p-4"><h2 className="font-bold">Invoice reconciliation / retention review</h2>{invoices.map(i=><p key={i.invoice_id} className="text-sm">{i.invoice_id} · {i.amount_cents/100} {i.currency} · {i.needs_reconciliation?"Late payment: verify and resolve with billing":"Retention review due"}</p>)}</section>}</div>;
}
