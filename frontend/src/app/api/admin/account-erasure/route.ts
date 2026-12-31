import { db } from "@/db";
import { sql } from "drizzle-orm";
import { envRoleForEmail, requireAdminOrigin, requireSuperAdmin } from "@/lib/admin";
import { errorToResponse } from "@/lib/http-error";
export async function GET(){
 try{
  await requireSuperAdmin();
  const rows=await db.execute(sql`select r.user_id,u.email,r.status,r.reason,r.verified_at
    from account_erasure_requests r join users u on u.id=r.user_id where r.status in ('queued','review')
    order by r.verified_at limit 100`);
  return Response.json({requests:rows},{headers:{"Cache-Control":"no-store"}});
 }catch(e){return errorToResponse(e)??Response.json({detail:"Unavailable"},{status:503});}
}
export async function POST(req:Request){
 try{
  requireAdminOrigin(req); const actor=await requireSuperAdmin();const body=await req.json().catch(()=>null);
  const id=body?.userId;
  if(typeof id!=="string"||! /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)||id===actor.userId||!["hold","retry"].includes(body?.action))return Response.json({detail:"Invalid review action"},{status:400});
  const ok=await db.transaction(async tx=>{
   await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"agd-erasure:"+id}))`);
   const [row]=await tx.execute<{status:string;reason:string;account_status:string;email:string;role:string}>(sql`select r.status,r.reason,p.account_status,u.email,p.role from account_erasure_requests r join users u on u.id=r.user_id join user_profiles p on p.user_id=u.id where r.user_id=${id}::uuid and r.verified_at is not null for update of r,p`);
   if(!row||!["review","queued"].includes(row.status))return false;
   if(body.action==="hold"){
     await tx.execute(sql`update account_erasure_requests set status='review',reason='legal_hold' where user_id=${id}::uuid`);
   }else{
     if(row.status!=="review"||row.role!=="user"||envRoleForEmail(row.email)||!["active","deletion_pending"].includes(row.account_status))return false;
     await tx.execute(sql`update account_erasure_requests set status='queued',reason=null,verified_at=now() where user_id=${id}::uuid`);
     await tx.execute(sql`update user_profiles set account_status='deletion_pending',updated_at=now() where user_id=${id}::uuid`);
     await tx.execute(sql`delete from word_sessions where user_id=${id}::uuid`);
     await tx.execute(sql`delete from contract_review_jobs where user_id=${id}::uuid`);
   }
   return true;
  });
  return Response.json({ok},{status:ok?200:409});
 }catch(e){return errorToResponse(e)??Response.json({detail:"Unavailable"},{status:503});}
}
