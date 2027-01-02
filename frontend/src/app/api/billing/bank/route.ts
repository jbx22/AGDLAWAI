import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/app/api/auth-helpers";
import { errorToResponse } from "@/lib/http-error";
import { bankSettings,digest,posted } from "@/lib/billing/bank";
import { sandboxAccount } from "@/lib/billing/sandbox";
import { getBillingPlan } from "@/lib/billing/plans";
import { db } from "@/db";
import { sql } from "drizzle-orm";

const reply=(data:object,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store","Vary":"Cookie"}});
type Order={provider_invoice_id:string;amount_cents:number;plan_id:string;created_at:string|Date;metadata:{quote:string;reported?:boolean}};
const pending=(id:string)=>sql`select provider_invoice_id,amount_cents,plan_id,created_at,metadata from subscriptions
  where user_id=${id}::uuid and provider='alrajhi' and status='pending' and currency='SAR'`;
export async function POST(req:NextRequest){
  if(req.headers.get("origin")!=="https://agdlawai.com"||req.headers.get("content-type")!=="application/json")return reply({},403);
  try{
    const {userId,userEmail}=await requireAuth();
    const bank=bankSettings();
    if(!bank||!userEmail||sandboxAccount(userId))return reply({},404);
    const b=await req.json();
    if(!b||Object.keys(b).some(k=>!["action","plan","ref"].includes(k))||!["open","cancel","report","check","resume"].includes(b.action))return reply({},400);
    let stamp:string|null=null;
    if(b.action==="check"){
      const [before]=await db.execute<Order>(pending(userId));
      if(!before?.metadata.reported||before.provider_invoice_id!==b.ref)return reply({},409);
      stamp=await posted(b.ref,before.amount_cents,bank.iban,userEmail,new Date(before.created_at).getTime());
      if(!stamp)return reply({waiting:true});
    }
    return await db.transaction(async tx=>{
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"moyasar:"+userId}))`);
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"chat-credit:"+userId}))`);
      const [profile]=await tx.execute<{tier:string}>(sql`select tier from user_profiles p where user_id=${userId}::uuid and account_status='active'
        and role not in ('admin','super_admin') and not exists(select 1 from account_erasure_requests where user_id=p.user_id and status<>'challenge') for update`);
      if(!profile)return reply({},403);
      const [existing]=await tx.execute<Order>(sql`${pending(userId)} for update`);
      if(!existing&&b.action==="resume")return reply({empty:true});
      if(existing&&b.action!=="open"&&b.action!=="resume"&&b.ref!==existing.provider_invoice_id)return reply({},409);
      if(existing&&b.action==="cancel"&&!existing.metadata.reported){
        await tx.execute(sql`update subscriptions set status='canceled',canceled_at=now() where provider='alrajhi' and provider_invoice_id=${b.ref} and user_id=${userId}::uuid`);
        return reply({closed:true});
      }
      const plan=getBillingPlan(existing?.plan_id??b.plan);
      if(!plan||!["business","founder_pro"].includes(plan.id)||(b.action==="open"&&b.plan!==plan.id))return reply({},409);
      const amount=plan.amountHalalas;
      const quote=digest(JSON.stringify([bank,plan,userId,"SAR","month"]));
      if(existing&&b.action==="report"){
        await tx.execute(sql`update subscriptions set metadata=metadata||jsonb_build_object('reported',true,'reported_at',now()) where user_id=${userId}::uuid and provider='alrajhi' and provider_invoice_id=${b.ref} and not (metadata ? 'reported')`);
        return reply({waiting:true});
      }
      const [prior]=await tx.execute<{tier:string}>(sql`select tier from agd_latest_terms where user_id=${userId}::uuid and current_period_end>now()`);
      const [card]=await tx.execute(sql`select id from account_checkout_attempts where user_id=${userId}::uuid and status='pending' limit 1`);
      const eligible=!card&&(!prior||prior.tier===plan.tier)&&(!existing||(existing.metadata.quote===quote&&existing.amount_cents===amount));
      if(!existing&&(!eligible||b.action!=="open"))return reply({},409);
      const ref=existing?.provider_invoice_id??"AG"+randomBytes(12).toString("hex").toUpperCase();
      if(!existing){
        const [rate]=await tx.execute(sql`select 1 from subscriptions where user_id=${userId}::uuid and provider='alrajhi' and created_at>now()-interval '1 day' offset 9 limit 1`);
        if(rate)return reply({},429);
        await tx.execute(sql`insert into subscriptions(user_id,provider,provider_invoice_id,plan_id,tier,status,amount_cents,currency,metadata)
          values(${userId}::uuid,'alrajhi',${ref},${plan.id},${plan.tier},'pending',${amount},'SAR',${JSON.stringify({quote,limit:plan.monthlyAiRequests,term:"month"})}::jsonb)`);
      }
      if(b.action==="check"){
        if(!existing?.metadata.reported||!stamp||!eligible)return reply({},409);
        await tx.execute(sql`select agd_expire_term(${userId}::uuid)`);
        await tx.execute(sql`update subscriptions set status='paid',started_at=now(),created_at=clock_timestamp(),updated_at=now(),
          current_period_end=((greatest(now(),(select current_period_end from agd_latest_terms where user_id=${userId}::uuid and tier=${plan.tier})) at time zone 'UTC')+interval '1 month') at time zone 'UTC',
          metadata=metadata||jsonb_build_object('placed_at',created_at,'posted',${stamp}::text)
          where provider='alrajhi' and provider_invoice_id=${ref} and user_id=${userId}::uuid and status='pending'`);
        await tx.execute(sql`update user_profiles set message_credits_used=case when tier=${plan.tier} then message_credits_used else 0 end,
          monthly_ai_limit=case when tier='Founder Pro' and ${plan.id}='founder_pro' then monthly_ai_limit else ${plan.monthlyAiRequests} end,
          tier=${plan.tier},updated_at=now() where user_id=${userId}::uuid`);
        return reply({paid:true});
      }
      const expires=(existing?new Date(existing.created_at).getTime():Date.now())+86400000;
      return reply({ref,amount:existing?.amount_cents??amount,expires,reported:!!existing?.metadata.reported,
        bank:eligible&&expires>Date.now()&&!existing?.metadata.reported?bank:null});
    });
  }catch(error){return errorToResponse(error)??reply({},503)}
}
