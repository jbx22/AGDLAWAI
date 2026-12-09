import {NextRequest,NextResponse} from "next/server";
import {requireAuth} from "@/app/api/auth-helpers";
import {errorToResponse} from "@/lib/http-error";
import {db} from "@/db";
import {contractReviewJobs as jobs} from "@/db/schema";
import {and,eq,desc,inArray,sql} from "drizzle-orm";
import {safeReviewInput} from "@/lib/reviewStages";
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const publicFields={id:jobs.id,title:jobs.title,status:jobs.status,stage:jobs.stage,results:jobs.results,error_code:jobs.error_code,created_at:jobs.created_at,updated_at:jobs.updated_at};
export async function GET(){try{const {userId}=await requireAuth();const rows=await db.select(publicFields).from(jobs).where(eq(jobs.user_id,userId)).orderBy(desc(jobs.created_at)).limit(50);return reply({enabled:process.env.AGD_BACKGROUND_REVIEW_ENABLED==="true" && (process.env.AGD_REVIEW_WORKER_SECRET?.length??0)>=32,jobs:rows});}catch(e){return errorToResponse(e)??reply({detail:"Unavailable"},503)}}
export async function POST(req:NextRequest){try{const {userId}=await requireAuth();if(process.env.AGD_BACKGROUND_REVIEW_ENABLED!=="true"||(process.env.AGD_REVIEW_WORKER_SECRET?.length??0)<32)return reply({detail:"Background review is disabled"},503);
 const input=safeReviewInput(await req.json().catch(()=>null));if(!input)return reply({detail:"Invalid input or missing consent"},400);
 const result=await db.transaction(async tx=>{
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"review-job:"+userId}))`);
  const [existing]=await tx.select({id:jobs.id}).from(jobs).where(and(eq(jobs.user_id,userId),eq(jobs.request_id,input.requestId)));if(existing)return {id:existing.id};
  const active=await tx.select({id:jobs.id}).from(jobs).where(and(eq(jobs.user_id,userId),inArray(jobs.status,["queued","running"]))).limit(2);
  if(active.length>=2)return null;
  const [row]=await tx.insert(jobs).values({user_id:userId,request_id:input.requestId,title:input.title,excerpt:input.excerpt,party:input.party,jurisdiction:input.jurisdiction}).returning({id:jobs.id});return row;
 });return result?reply(result,202):reply({detail:"Two active reviews maximum"},429);
}catch(e){return errorToResponse(e)??reply({detail:"Unavailable"},503)}}
export async function PATCH(req:NextRequest){try{const {userId}=await requireAuth();const body=await req.json().catch(()=>null);if(!body||!uuid.test(String(body.id))||!["cancel","resume","delete"].includes(body.action))return reply({detail:"Invalid action"},400);
 const changed=await db.transaction(async tx=>{
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"review-job:"+userId}))`);
  if(body.action==="delete")return tx.delete(jobs).where(and(eq(jobs.id,body.id),eq(jobs.user_id,userId),inArray(jobs.status,["completed","failed","cancelled"]))).returning({id:jobs.id});
  if(body.action==="resume"){
   if(process.env.AGD_BACKGROUND_REVIEW_ENABLED!=="true")return [];
   const active=await tx.select({id:jobs.id}).from(jobs).where(and(eq(jobs.user_id,userId),inArray(jobs.status,["queued","running"]))).limit(2);if(active.length>=2)return [];
   return tx.update(jobs).set({status:"queued",lease_token:null,lease_until:null,error_code:null,updated_at:new Date()}).where(and(eq(jobs.id,body.id),eq(jobs.user_id,userId),eq(jobs.status,"failed"))).returning({id:jobs.id});
  }
  return tx.update(jobs).set({status:"cancelled",lease_token:null,lease_until:null,updated_at:new Date()}).where(and(eq(jobs.id,body.id),eq(jobs.user_id,userId),inArray(jobs.status,["queued","running","failed"]))).returning({id:jobs.id});
 });return changed.length?reply({ok:true}):reply({detail:"Action unavailable"},409);
}catch(e){return errorToResponse(e)??reply({detail:"Unavailable"},503)}}
