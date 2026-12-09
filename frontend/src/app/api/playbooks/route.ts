import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/app/api/auth-helpers";
import { errorToResponse } from "@/lib/http-error";
import { db } from "@/db";
import { contractPlaybooks as p } from "@/db/schema";
import { and, eq, desc } from "drizzle-orm";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function reply(data:unknown,status=200){return NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}})}
function fail(e:unknown){return errorToResponse(e)??reply({detail:"Playbook operation failed"},500)}
function fields(body:unknown){
  if (!body || typeof body!=="object" || Array.isArray(body)) return null;
  const b=body as Record<string,unknown>;
  const read=(k:string,max:number)=>typeof b[k]==="string" && (b[k] as string).length<=max ? (b[k] as string).trim():null;
  const title=read("title",150),jurisdiction=read("jurisdiction",150),party=read("party",150),preferred=read("preferred",4000),unacceptable=read("unacceptable",4000),fallback=read("fallback",4000);
  if(!title||!jurisdiction||!party||!preferred||unacceptable===null||fallback===null)return null;
  return {title,jurisdiction,party,preferred,unacceptable,fallback};
}
export async function GET(req:NextRequest){try{const {userId}=await requireAuth();const id=req.nextUrl.searchParams.get("id");if(id&&!uuid.test(id))return reply({detail:"Invalid id"},400);
const rows=await db.select().from(p).where(id?and(eq(p.user_id,userId),eq(p.id,id)):eq(p.user_id,userId)).orderBy(desc(p.updated_at)).limit(100);
return id?(rows[0]?reply(rows[0]):reply({detail:"Not found"},404)):reply(rows);}catch(e){return fail(e)}}
export async function POST(req:NextRequest){try{const {userId}=await requireAuth();const data=fields(await req.json().catch(()=>null));if(!data)return reply({detail:"Required fields or length invalid"},400);
const [row]=await db.insert(p).values({...data,user_id:userId}).returning();return reply(row,201);}catch(e){return fail(e)}}
export async function PATCH(req:NextRequest){try{const {userId}=await requireAuth();const id=req.nextUrl.searchParams.get("id");const data=fields(await req.json().catch(()=>null));if(!id||!uuid.test(id)||!data)return reply({detail:"Invalid id or fields"},400);
const [row]=await db.update(p).set({...data,updated_at:new Date()}).where(and(eq(p.id,id),eq(p.user_id,userId))).returning();return row?reply(row):reply({detail:"Not found"},404);}catch(e){return fail(e)}}
export async function DELETE(req:NextRequest){try{const {userId}=await requireAuth();const id=req.nextUrl.searchParams.get("id");if(!id||!uuid.test(id))return reply({detail:"Invalid id"},400);
const [row]=await db.delete(p).where(and(eq(p.id,id),eq(p.user_id,userId))).returning({id:p.id});return row?reply({ok:true}):reply({detail:"Not found"},404);}catch(e){return fail(e)}}
