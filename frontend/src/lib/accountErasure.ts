import { createHmac, createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { deliverEmail } from "@/lib/contact-mail";
import { validAccountEmail } from "@/lib/accountEmail";
import { envRoleForEmail } from "@/lib/admin";
import { jsonHttpError } from "@/lib/http-error";

const receiptHash = (value: string) => createHash("sha256").update(value).digest("hex");
const challengeHash = (userId: string, nonce: string, code: string) =>
  createHmac("sha256", process.env.AUTH_SECRET!).update("agd-delete:" + userId + ":" + nonce + ":" + code).digest("hex");
export const validReceipt = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{43}$/.test(v);
export async function erasureStatus(receipt: string) {
  const [row] = await db.execute<{status:string;reason:string|null;review_at:string|null}>(sql`
    select status, reason, review_at from account_erasure_requests where receipt_hash=${receiptHash(receipt)} and status<>'challenge'`);
  return row ? { status: row.status, review: row.status === "review", reviewAt: row.review_at } : null;
}
export async function sendErasureCode(userId: string, email: string) {
  if (!process.env.AUTH_SECRET || !validAccountEmail(email)) throw jsonHttpError("Verification unavailable", 503);
  const code = String(randomInt(100000, 1000000)), nonce = randomUUID(), receipt = randomBytes(32).toString("base64url");
  await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"agd-erasure:" + userId}))`);
    const [current] = await tx.execute<{status:string;email:string}>(sql`
      select p.account_status as status,u.email from users u join user_profiles p on p.user_id=u.id
      where u.id=${userId}::uuid`);
    if (current?.status !== "active" || current.email !== email) throw jsonHttpError("Account unavailable",403);
    const [previous] = await tx.execute<{status:string;recent:boolean}>(sql`
       select status, requested_at > now()-interval '1 minute' as recent from account_erasure_requests where user_id=${userId}::uuid`);
    if(previous && (previous.status!=="challenge" || previous.recent)) throw jsonHttpError("Please wait or contact support",429);
    await tx.execute(sql`insert into account_erasure_requests(user_id,receipt_hash,challenge_hash,nonce,expires_at,status)
       values(${userId}::uuid,${receiptHash(receipt)},${challengeHash(userId,nonce,code)},${nonce}::uuid,now()+interval '10 minutes','challenge')
       on conflict(user_id) do update set receipt_hash=excluded.receipt_hash,challenge_hash=excluded.challenge_hash,
       nonce=excluded.nonce,expires_at=excluded.expires_at,requested_at=now(),attempts=0,status='challenge'`);
  });
  const delivered = await deliverEmail(email, {subject:"AGD LAW AI | Account deletion verification",text:
    "Your verification code is " + code + ". It expires in 10 minutes. Do not share this code. If you did not request account deletion, ignore it."}).catch(()=>false);
  if (!delivered) throw jsonHttpError("Unable to deliver verification code",503);
  return receipt;
}
export async function confirmErasure(userId:string,email:string,code:string,receipt:string) {
  if(!process.env.AUTH_SECRET || !/^\d{6}$/.test(code) || !validReceipt(receipt)) throw jsonHttpError("Invalid verification",400);
  const result = await db.transaction(async tx=>{
    // Coordinate with checkout/callback and storage writes; the account cannot be reactivated by a callback.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"moyasar:" + userId}))`);
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"chat-credit:" + userId}))`);
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"trial:" + userId}))`);
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"agd-erasure:" + userId}))`);
    const [p] = await tx.execute<{status:string;role:string;email:string}>(sql`
      select p.account_status as status,p.role,u.email from users u join user_profiles p on p.user_id=u.id where u.id=${userId}::uuid for update of p,u`);
    if(p?.status!=="active" || p.email!==email) return "invalid";
    const [r] = await tx.execute<{challenge_hash:string;nonce:string;receipt_hash:string;valid:boolean}>(sql`
      select challenge_hash,nonce,receipt_hash,(status='challenge' and attempts<5 and expires_at>now()) as valid
      from account_erasure_requests where user_id=${userId}::uuid`);
    if(!r?.valid) return "invalid";
    if(r.receipt_hash!==receiptHash(receipt) || !timingSafeEqual(Buffer.from(r.challenge_hash,"hex"),Buffer.from(challengeHash(userId,r.nonce,code),"hex"))) {
      await tx.execute(sql`update account_erasure_requests set attempts=attempts+1 where user_id=${userId}::uuid`);
      return "invalid";
    }
    if(p.role!=="user" || envRoleForEmail(email)) {
      await tx.execute(sql`update account_erasure_requests set status='review',reason='privileged_account',review_at=now()+interval '7 days',verified_at=now(),challenge_hash='' where user_id=${userId}::uuid`);
      return "review";
    }
    await tx.execute(sql`update account_erasure_requests set status='queued',verified_at=now(),challenge_hash='' where user_id=${userId}::uuid`);
    await tx.execute(sql`update user_profiles set account_status='deletion_pending',updated_at=now() where user_id=${userId}::uuid`);
    await tx.execute(sql`update users set auth_revoked_at=now() where id=${userId}::uuid`);
    await tx.execute(sql`delete from word_sessions where user_id=${userId}::uuid`);
    await tx.execute(sql`delete from contract_review_jobs where user_id=${userId}::uuid`);
    return "queued";
  });
  if(result==="invalid") throw jsonHttpError("Invalid or expired code",400);
  return result;
}
