import {NextResponse} from "next/server";
import {and,eq,gt,lt} from "drizzle-orm";
import {db} from "@/db";
import {wordSessions} from "@/db/schema";
import {requireAuth} from "@/app/api/auth-helpers";
import {errorToResponse} from "@/lib/http-error";
import {tokenPattern,digest,opaqueToken,wordToken} from "@/lib/wordSession";

const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const sameOrigin=(req:Request)=>req.headers.get("origin")===new URL(process.env.AUTH_URL || req.url).origin;
export async function POST(req:Request) {
    if (!sameOrigin(req) || !req.headers.get("content-type")?.startsWith("application/json")) return reply({},403);
    try {
        const input=await req.json().catch(()=>null);
        if (input?.action==="authorize" && typeof input.challenge==="string" && tokenPattern.test(input.challenge)) {
            const {userId}=await requireAuth();
            const code=opaqueToken();
            await db.transaction(async tx=>{
                await tx.delete(wordSessions).where(lt(wordSessions.expires_at,new Date()));
                await tx.insert(wordSessions).values({digest:digest(code),challenge:input.challenge,user_id:userId,
                    expires_at:new Date(Date.now()+120000)});
            });
            return reply({code});
        }
        if (input?.action==="exchange" && typeof input.code==="string" && tokenPattern.test(input.code) &&
            typeof input.verifier==="string" && tokenPattern.test(input.verifier)) {
            const token=opaqueToken();
            const changed=await db.update(wordSessions).set({digest:digest(token),challenge:null,expires_at:new Date(Date.now()+30*60000)})
                .where(and(eq(wordSessions.digest,digest(input.code)),eq(wordSessions.challenge,digest(input.verifier)),gt(wordSessions.expires_at,new Date())))
                .returning({userId:wordSessions.user_id});
            return changed.length ? reply({token}) : reply({},401);
        }
        return reply({},400);
    } catch(err) { return errorToResponse(err) ?? reply({},503); }
}
export async function DELETE(req:Request) {
    if(!sameOrigin(req)) return reply({},403);
    const token=wordToken(req);
    if(token) await db.delete(wordSessions).where(eq(wordSessions.digest,digest(token)));
    return reply({ok:true});
}
