"use client";
import {useState,useEffect} from "react";
import Link from "next/link";
import {Button} from "@/components/ui/button";
type Item={user_id:string;email:string;status:string;reason:string|null;verified_at:string};
export default function ErasureReview(){
 const [items,setItems]=useState<Item[]>([]),[message,setMessage]=useState("");
 async function load(){const r=await fetch("/api/admin/account-erasure",{cache:"no-store"});if(!r.ok){setMessage("Unable to load verified requests.");return;}setItems((await r.json()).requests);}
 useEffect(()=>{void load();},[]);
 async function act(id:string,action:"hold"|"retry"){
  if(!window.confirm(action==="hold"?"Place this verified request on legal review hold?":"Confirm that the legal, payment and shared ownership review is resolved. Re-run the automatic eligibility checks?"))return;
  const r=await fetch("/api/admin/account-erasure",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({userId:id,action})});
  setMessage(r.ok?"Review updated.":"Review could not be updated.");await load();
 }
 return <div className="p-5 max-w-3xl mx-auto space-y-4"><Link href="/super-admin" className="underline">Back to Super Admin</Link><h1 className="text-2xl font-bold">Verified account deletion requests</h1><p className="text-sm">This list contains requests awaiting erasure or review. Resolve lawful retention and third-party ownership before retry. Retry never bypasses automated safety checks.</p><p role="status">{message}</p>{items.map(r=><section key={r.user_id} className="border rounded-lg p-4 space-y-3"><p>{r.email}</p><p>{r.status} · {r.reason??"queued"}</p><div className="flex flex-wrap gap-2">{r.status==="queued"?<Button variant="outline" onClick={()=>void act(r.user_id,"hold")}>Legal review hold</Button>:<Button variant="outline" onClick={()=>void act(r.user_id,"retry")}>Retry after review</Button>}</div></section>)}</div>;
}
