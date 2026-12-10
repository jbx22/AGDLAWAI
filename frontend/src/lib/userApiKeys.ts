import { ollamaEndpoint } from "./clauseReview";
import crypto from "crypto";
import { db } from "@/db";
import { userApiKeys } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import type { UserApiKeys } from "./llm";

export type ApiKeyProvider = "claude" | "gemini" | "openai" | "deepseek" | "openrouter";
export type ApiKeySource = "user" | "env" | null;
export type ApiKeyStatus = Record<ApiKeyProvider, boolean> & {
    ollama: boolean;
    sources: Record<ApiKeyProvider, ApiKeySource>;
};

type EncryptedKeyRow = {
    provider: ApiKeyProvider;
    encrypted_key: string;
    iv: string;
    auth_tag: string;
};

const PROVIDERS: ApiKeyProvider[] = ["deepseek", "openai", "claude", "gemini", "openrouter"];

function envApiKey(provider: ApiKeyProvider): string | null {
    if (provider === "deepseek") {
        return process.env.DEEPSEEK_API_KEY?.trim() || null;
    }
    if (provider === "openai") {
        return process.env.OPENAI_API_KEY?.trim() || null;
    }
    return null;
}

export function hasEnvApiKey(provider: ApiKeyProvider): boolean {
    return !!envApiKey(provider);
}

function encryptionKey(): Buffer {
    const secret = process.env.USER_API_KEYS_ENCRYPTION_SECRET || process.env.API_KEY_ENCRYPTION_KEY || process.env.AUTH_SECRET;
    if (!secret) {
        throw new Error("USER_API_KEYS_ENCRYPTION_SECRET is not configured");
    }
    return crypto.createHash("sha256").update(secret).digest();
}

function encrypt(value: string): Omit<EncryptedKeyRow, "provider"> {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
    const encrypted = Buffer.concat([
        cipher.update(value, "utf8"),
        cipher.final(),
    ]);
    return {
        encrypted_key: encrypted.toString("base64"),
        iv: iv.toString("base64"),
        auth_tag: cipher.getAuthTag().toString("base64"),
    };
}

function decrypt(row: EncryptedKeyRow): string | null {
    const legacy = /^[0-9a-f]{32}$/i.test(row.iv);
    const encoding = legacy ? "hex" : "base64";
    try {
        // Earlier account settings stored a 16-byte hexadecimal IV and used the
        // first 32 bytes of the configured encryption or authentication secret.
        const secret = process.env.API_KEY_ENCRYPTION_KEY || process.env.AUTH_SECRET;
        const key = legacy
            ? Buffer.from((secret || "jbl-biz-law-fallback-encryption-key-32c").slice(0, 32), "utf8")
            : encryptionKey();
        const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(row.iv, encoding));
        decipher.setAuthTag(Buffer.from(row.auth_tag, encoding));
        return Buffer.concat([
            decipher.update(Buffer.from(row.encrypted_key, encoding)),
            decipher.final(),
        ]).toString("utf8");
    } catch {
        console.error("[user-api-keys] unable to read stored key", { provider: row.provider });
        return null;
    }
}

function isProvider(value: string): value is ApiKeyProvider {
    return (PROVIDERS as string[]).includes(value);
}

export function normalizeApiKeyProvider(value: string): ApiKeyProvider | null {
    return isProvider(value) ? value : null;
}

export async function getUserApiKeyStatus(userId: string): Promise<ApiKeyStatus> {
    const personal = await getPersonalApiKeys(userId);
    const sources = {} as ApiKeyStatus["sources"];
    const configured = {} as Record<ApiKeyProvider, boolean>;
    for (const provider of PROVIDERS) {
        sources[provider] = personal[provider] ? "user" : hasEnvApiKey(provider) ? "env" : null;
        configured[provider] = sources[provider] !== null;
    }
    return { ...configured, sources, ollama: Boolean(ollamaEndpoint(process.env.AGD_OLLAMA_URL) && process.env.AGD_OLLAMA_MODEL?.trim()) };
}

export async function getPersonalApiKeys(userId: string): Promise<UserApiKeys> {
    const keys: UserApiKeys = { deepseek: null, claude: null, gemini: null, openai: null };
    const rows = await db.select({
        provider: userApiKeys.provider,
        encrypted_key: userApiKeys.encrypted_key,
        iv: userApiKeys.iv,
        auth_tag: userApiKeys.auth_tag,
    }).from(userApiKeys).where(eq(userApiKeys.user_id, userId));

    for (const row of rows) {
        const provider = normalizeApiKeyProvider(row.provider);
        if (provider) keys[provider] = decrypt({ ...row, provider });
    }
    return keys;
}

export async function getUserApiKeys(userId: string): Promise<UserApiKeys> {
    const personal = await getPersonalApiKeys(userId);
    return {
        ...personal,
        deepseek: personal.deepseek ?? envApiKey("deepseek"),
        openai: personal.openai ?? envApiKey("openai"),
    };
}

export async function saveUserApiKey(userId: string, provider: ApiKeyProvider, value: string | null): Promise<void> {
    if (!value) {
        await db.delete(userApiKeys)
            .where(and(eq(userApiKeys.user_id, userId), eq(userApiKeys.provider, provider)));
        return;
    }

    const fields = { ...encrypt(value), updated_at: new Date() };
    await db.insert(userApiKeys).values({ user_id: userId, provider, ...fields }).onConflictDoUpdate({
        target: [userApiKeys.user_id, userApiKeys.provider],
        set: fields,
    });
}
