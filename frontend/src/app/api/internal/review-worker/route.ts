import {NextResponse} from "next/server";
import {randomUUID,timingSafeEqual,createHash} from "node:crypto";
import {db} from "@/db";
import {contractReviewJobs as jobs,userProfiles} from "@/db/schema";
import {and,eq,sql,lt,asc} from "drizzle-orm";
import {reserveChatCredit} from "@/lib/billing/consumeCredit";
import {getPersonalApiKeys} from "@/lib/userApiKeys";
import {completeText,DEFAULT_MAIN_MODEL} from "@/lib/llm";
import {reviewStagePrompt,REVIEW_STAGES} from "@/lib/reviewStages";
export const runtime="nodejs";
function authorized(req:Request){const secret=process.env.AGD_REVIEW_WORKER_SECRET;if(!secret||secret.length<32)return false;const digest=(s:string)=>createHash("sha256").update(s).digest();return timingSafeEqual(digest(req.headers.get("authorization")??""),digest("Bearer "+secret));}
export async function POST(req:Request){
 if(!authorized(req))return NextResponse.json({detail:"Not found"},{status:404});
 if(process.env.AGD_BACKGROUND_REVIEW_ENABLED!=="true")return NextResponse.json({enabled:false});
 try {
  // Expired in-flight work is never automatically replayed: its provider charge may be uncertain.
  await db.update(jobs).set({status:"failed",error_code:"interrupted",lease_token:null,lease_until:null,updated_at:new Date()}).where(and(eq(jobs.status,"running"),lt(jobs.lease_until,new Date())));
  const token=randomUUID();
  const claimed=await db.transaction(async tx=>{
   const [row]=await tx.select().from(jobs).where(eq(jobs.status,"queued")).orderBy(asc(jobs.created_at)).limit(1).for("update",{skipLocked:true});if(!row)return null;
   await tx.update(jobs).set({status:"running",lease_token:token,lease_until:new Date(Date.now()+300000),updated_at:new Date()}).where(eq(jobs.id,row.id));return row;
  });
  if(!claimed)return NextResponse.json({idle:true});
  const lease=and(eq(jobs.id,claimed.id),eq(jobs.lease_token,token),eq(jobs.status,"running"));
  try{
   const [profile]=await db.select({status:userProfiles.account_status}).from(userProfiles).where(eq(userProfiles.user_id,claimed.user_id));
   if(profile?.status!=="active")throw Error("inactive");
   const prompt=reviewStagePrompt(claimed.stage,claimed.excerpt,claimed.party,claimed.jurisdiction);
   const keys=await getPersonalApiKeys(claimed.user_id);
   const reserve=await reserveChatCredit(claimed.user_id,DEFAULT_MAIN_MODEL,keys);
   if(!reserve.ok){await db.update(jobs).set({status:"failed",error_code:"quota_or_key",lease_token:null,lease_until:null,updated_at:new Date()}).where(lease);return NextResponse.json({processed:true});}
   const result=await completeText({model:DEFAULT_MAIN_MODEL,...prompt,apiKeys:keys,maxTokens:1800});
   if(!result.trim())throw Error("empty");
   const prior=Array.isArray(claimed.results)?claimed.results:[];
   const next=claimed.stage+1;
   await db.update(jobs).set({stage:next,results:[...prior,{stage:REVIEW_STAGES[claimed.stage].id,text:result.slice(0,30000),verification:"unverified_ai_screening"}],status:next===REVIEW_STAGES.length?"completed":"queued",lease_token:null,lease_until:null,updated_at:new Date()}).where(lease);
  }catch{await db.update(jobs).set({status:"failed",error_code:"processing_interrupted",lease_token:null,lease_until:null,updated_at:new Date()}).where(lease);}
  return NextResponse.json({processed:true});
 }catch{return NextResponse.json({detail:"Worker unavailable"},{status:503});}
}
