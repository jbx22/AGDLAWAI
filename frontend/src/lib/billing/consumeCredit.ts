import { ollamaEndpoint } from "@/lib/clauseReview";
import { db } from "@/db";
import { userProfiles } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { getTierPolicy } from "./plans";
import { providerForModel, type UserApiKeys } from "@/lib/llm";

type CreditTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function reserveChatCredit(userId: string, model: string, keys: UserApiKeys, tx?: CreditTransaction) {
    const provider = providerForModel(model);
    if (provider === "ollama") {
        if (!ollamaEndpoint(process.env.AGD_OLLAMA_URL) || !process.env.AGD_OLLAMA_MODEL?.trim())
            return {ok:false as const,status:503,detail:"Local model is unavailable."};
        return reserveModelAllowance(userId,false,tx);
    }
    const ownKey = Boolean(keys[provider]?.trim());
    if (!ownKey && (provider !== "deepseek" || !process.env.DEEPSEEK_API_KEY?.trim())) {
        return { ok: false as const, status: 402, detail: "Configure your own provider key or select the included DeepSeek model." };
    }
    return reserveModelAllowance(userId, ownKey, tx);
}

export async function reserveModelAllowance(userId: string, ownKey: boolean, transaction?: CreditTransaction) {
    const reserve = async (tx: CreditTransaction) => {
        const [erasing]=await tx.execute<{blocked:boolean}>(sql`select exists(select 1 from account_erasure_requests
            where user_id=${userId}::uuid and status<>'challenge' and reason is distinct from 'privileged_account') as blocked`);
        if(erasing?.blocked)return {ok:false as const,status:403,detail:"Account deletion review: AI is unavailable."};
        await tx.execute(sql`select agd_expire_term(${userId}::uuid)`);
        const [profile] = await tx.select().from(userProfiles)
            .where(eq(userProfiles.user_id, userId)).limit(1);
        if (!profile || profile.account_status !== "active") {
            return { ok: false as const, status: 403, detail: "Active account profile required." };
        }
        if (ownKey) return { ok: true as const };
        const policy = getTierPolicy(profile.tier, profile.monthly_ai_limit);
        if (!policy.deepseek) {
            return { ok: false as const, status: 402, detail: "This plan does not include platform-funded AI." };
        }
        const now = new Date();
        const nextReset = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
        const reset = profile.credits_reset_date <= now;
        const used = reset ? 0 : profile.message_credits_used;
        if (used >= policy.monthlyAiRequests) {
            return { ok: false as const, status: 402, code: "monthly_limit", detail: "Monthly AI request limit reached." };
        }
        await tx.update(userProfiles).set({
            message_credits_used: used + 1,
            credits_reset_date: reset ? nextReset : profile.credits_reset_date,
            updated_at: now,
        }).where(eq(userProfiles.user_id, userId));
        return { ok: true as const };
    };
    return transaction ? reserve(transaction) : db.transaction(reserve);
}
