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
  const result=await processAccountErasure();
  return Response.json({result});
 }catch {
  console.warn("Account deletion worker unavailable; request remains queued");
  return Response.json({detail:"Retry needed"},{status:503});
 }
}
