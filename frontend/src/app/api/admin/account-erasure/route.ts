import { db } from "@/db";
import { sql } from "drizzle-orm";
import { envRoleForEmail, requireAdminOrigin, requireSuperAdmin } from "@/lib/admin";
import { errorToResponse } from "@/lib/http-error";
export async function GET(){
 try{
  await requireSuperAdmin();
  const rows=await db.execute(sql`select r.user_id,u.email,r.status,r.reason,r.verified_at,r.review_at,r.review_basis
    from account_erasure_requests r left join users u on u.id=r.user_id where r.status in ('queued','review') or (r.status='complete' and r.completed_at<now()-interval '90 days')
    order by r.review_at nulls last,r.verified_at limit 100`);
  const checkouts=await db.execute(sql`select a.id,a.user_id,a.invoice_id,a.created_at from account_checkout_attempts a join account_erasure_requests r on r.user_id=a.user_id where r.status='review' and a.status='pending'`);
  const invoices=await db.execute(sql`select provider,invoice_id,amount_cents,currency,plan_id,paid_at,needs_reconciliation,retention_review_at
      from erased_account_invoices where needs_reconciliation or retention_review_at<=now() order by paid_at limit 100`);
  return Response.json({requests:rows,checkouts,invoices},{headers:{"Cache-Control":"no-store"}});
 }catch(e){return errorToResponse(e)??Response.json({detail:"Unavailable"},{status:503});}
}
export async function POST(req:Request){
 try{
  requireAdminOrigin(req); const actor=await requireSuperAdmin();const body=await req.json().catch(()=>null);
  const id=body?.userId;
  if(typeof id!=="string"||! /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)||id===actor.userId||!["hold","retry","handover","retire","close_checkout"].includes(body?.action))return Response.json({detail:"Invalid review action"},{status:400});
  const basis=typeof body?.basis==="string"?body.basis.trim():"";
  const reviewAt=typeof body?.reviewAt==="string"?new Date(body.reviewAt):null;
  if(basis.length<10||basis.length>500||(["hold","handover"].includes(body.action)&&(!reviewAt||!Number.isFinite(reviewAt.getTime())||reviewAt.getTime()<=Date.now()||reviewAt.getTime()>Date.now()+30*86400000)))return Response.json({detail:"Specific review basis and (for hold/handover) review date within 30 days required"},{status:400});
  const ok=await db.transaction(async tx=>{
   await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"agd-erasure:"+id}))`);
   if(body.action==="retire") {
     // Explicit operator confirmation: any backup containing the account has expired, or replay has separately been preserved.
     const removed=await tx.execute(sql`delete from account_erasure_requests where user_id=${id}::uuid and status='complete' and completed_at<now()-interval '90 days' returning user_id`);
     if(removed.length===1)await tx.execute(sql`insert into admin_audit_logs(actor_user_id,actor_email,action,entity_type,metadata)
       values(${actor.userId}::uuid,${actor.email},'account_erasure.retire','deletion_tombstone',jsonb_build_object('basis',${basis}::text))`);
     return removed.length===1;
   }
   const [row]=await tx.execute<{status:string;reason:string;account_status:string;email:string;role:string}>(sql`select r.status,r.reason,p.account_status,u.email,p.role from account_erasure_requests r join users u on u.id=r.user_id join user_profiles p on p.user_id=u.id where r.user_id=${id}::uuid and r.verified_at is not null for update of r,p`);
   if(!row||!["review","queued"].includes(row.status))return false;
   if(body.action==="close_checkout"){
     if(row.status!=="review"||row.reason!=="open_payment"||typeof body.attemptId!=="string"||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(body.attemptId))return false;
     const closed=await tx.execute(sql`update account_checkout_attempts set status='closed' where id=${body.attemptId}::uuid and user_id=${id}::uuid and status='pending' returning id`);
     if(closed.length!==1)return false;
   }else if(body.action==="hold"){
     await tx.execute(sql`update account_erasure_requests set status='review',reason='legal_hold',review_basis=${basis},review_at=${reviewAt!.toISOString()}::timestamptz where user_id=${id}::uuid`);
     if(row.reason==="shared_handover"){
       await tx.execute(sql`update user_profiles set account_status='deletion_pending',updated_at=now() where user_id=${id}::uuid`);
       await tx.execute(sql`update users set auth_revoked_at=now() where id=${id}::uuid`);
       await tx.execute(sql`delete from word_sessions where user_id=${id}::uuid`);
     }
   }else if(body.action==="handover"){
     // Reopen only after the requester has explicitly agreed to temporary access for shared handover.
     if(row.status!=="review"||row.reason!=="shared_content"||row.role!=="user"||envRoleForEmail(row.email)||row.account_status!=="deletion_pending")return false;
     await tx.execute(sql`update account_erasure_requests set reason='shared_handover',review_basis=${basis},review_at=${reviewAt!.toISOString()}::timestamptz where user_id=${id}::uuid`);
     await tx.execute(sql`update user_profiles set account_status='active',updated_at=now() where user_id=${id}::uuid`);
   }else{
     if(row.status!=="review"||row.role!=="user"||envRoleForEmail(row.email)||!["active","deletion_pending"].includes(row.account_status))return false;
     await tx.execute(sql`update account_erasure_requests set status='queued',reason=null,verified_at=now(),review_basis=null,review_at=null where user_id=${id}::uuid`);
     await tx.execute(sql`update user_profiles set account_status='deletion_pending',updated_at=now() where user_id=${id}::uuid`);
     await tx.execute(sql`update users set auth_revoked_at=now() where id=${id}::uuid`);
     await tx.execute(sql`delete from word_sessions where user_id=${id}::uuid`);
     await tx.execute(sql`delete from contract_review_jobs where user_id=${id}::uuid`);
   }
   await tx.execute(sql`insert into admin_audit_logs(actor_user_id,actor_email,action,entity_type,entity_id,target_user_id,metadata)
        values(${actor.userId}::uuid,${actor.email},${"account_erasure."+body.action},'user',${id},${id}::uuid,
        jsonb_build_object('basis',${basis}::text,'reviewAt',${reviewAt?.toISOString()??null}::text,'checkoutAttempt',${body.action==='close_checkout'?body.attemptId:null}::text))`);
   return true;
  });
  return Response.json({ok},{status:ok?200:409});
 }catch(e){return errorToResponse(e)??Response.json({detail:"Unavailable"},{status:503});}
}
