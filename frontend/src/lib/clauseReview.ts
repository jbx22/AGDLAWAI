export type ClauseProvider = "included" | "openrouter" | "ollama";
export function parseClauseRequest(input: unknown) {
    if (!input || typeof input !== "object") return null;
    const { excerpt, instruction, provider, model, consent } = input as Record<string, unknown>;
    if (consent !== true || typeof excerpt !== "string" || !excerpt.trim() || excerpt.length > 16000 ||
        typeof instruction !== "string" || !instruction.trim() || instruction.length > 600) return null;
    if (provider !== "included" && provider !== "openrouter" && provider !== "ollama") return null;
    if (provider === "openrouter" && (typeof model !== "string" ||
        !/^[a-z0-9][a-z0-9_.-]{0,79}\/[a-z0-9][a-z0-9_.:-]{0,100}$/i.test(model))) return null;
    return { excerpt, instruction, provider: provider as ClauseProvider, model: provider === "openrouter" ? String(model) : "" };
}
export function ollamaEndpoint(base?: string) {
    if (!base) return null;
    try {
        const url = new URL(base);
        if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) return null;
        return new URL("/v1/chat/completions", url).toString();
    } catch { return null; }
}

export function completedClause(choice: {finish_reason?: unknown; message?: {content?: unknown}} | undefined): string | null {
    const text=choice?.message?.content;
    if (choice?.finish_reason !== "stop" || typeof text !== "string" || !text.trim() || text.length > 32000) return null;
    return text.trim();
}
