import {createHash, randomBytes} from "node:crypto";
import {and, eq, gt, isNull} from "drizzle-orm";
import {db} from "@/db";
import {wordSessions,userProfiles} from "@/db/schema";
import {requireAuth} from "@/app/api/auth-helpers";
import {jsonHttpError} from "@/lib/http-error";

export const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
export const digest = (value:string) => createHash("sha256").update(value).digest("base64url");
export const opaqueToken = () => randomBytes(32).toString("base64url");
export function wordToken(req:Request) {
    const header=req.headers.get("authorization");
    if (!header?.startsWith("Bearer ")) return null;
    const token=header.slice(7);
    return tokenPattern.test(token) ? token : null;
}
export async function clauseActor(req:Request) {
    if (!req.headers.has("authorization")) return requireAuth();
    const token=wordToken(req);
    if (!token) throw jsonHttpError("Word authorization expired",401);
    const [row]=await db.select({userId:wordSessions.user_id}).from(wordSessions)
      .innerJoin(userProfiles,eq(userProfiles.user_id,wordSessions.user_id))
      .where(and(eq(wordSessions.digest,digest(token)),isNull(wordSessions.challenge),
          gt(wordSessions.expires_at,new Date()),eq(userProfiles.account_status,"active"))).limit(1);
    if (!row) throw jsonHttpError("Word authorization expired",401);
    return row;
}
