import { authorizedWorker } from "@/lib/workerAuth";
import { processAccountErasure } from "@/lib/eraseAccountData";
import { db } from "@/db";
import { sql } from "drizzle-orm";
export const runtime="nodejs";
export async function POST(req:Request) {
 if(!authorizedWorker(req))return new Response(null,{status:404});
 try {
  await db.execute(sql`delete from account_erasure_requests where status='challenge' and expires_at<now()-interval '1 day'`);
  await db.execute(sql`update account_erasure_requests set receipt_hash=null where status='complete' and receipt_hash is not null and completed_at<now()-interval '90 days'`);
  const due=await db.execute<{user_id:string}>(sql`select user_id from account_erasure_requests where status='review' and reason='shared_handover' and review_at<=now() limit 10`);
  for(const {user_id:id} of due)await db.transaction(async tx=>{
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"agd-erasure:"+id}))`);
    const changed=await tx.execute(sql`update account_erasure_requests set reason='shared_content',review_at=now()+interval '7 days'
      where user_id=${id}::uuid and status='review' and reason='shared_handover' and review_at<=now() returning user_id`);
    if(changed.length){
      await tx.execute(sql`update user_profiles set account_status='deletion_pending',updated_at=now() where user_id=${id}::uuid`);
      await tx.execute(sql`update users set auth_revoked_at=now() where id=${id}::uuid`);
      await tx.execute(sql`delete from word_sessions where user_id=${id}::uuid`);
    }
  });
  const result=await processAccountErasure();
  return Response.json({result});
 }catch {
  console.warn("Account deletion worker unavailable; request remains queued");
  return Response.json({detail:"Retry needed"},{status:503});
 }
}
