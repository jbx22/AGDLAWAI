import { streamClaude, completeClaudeText } from "./claude";
import { streamDeepSeek, completeDeepSeekText } from "./deepseek";
import { streamGemini, completeGeminiText } from "./gemini";
import { streamOpenAI, completeOpenAIText } from "./openai";
import { providerForModel } from "./models";
import type { StreamChatParams, StreamChatResult, UserApiKeys } from "./types";

export * from "./types";
export * from "./models";

export async function streamChatWithTools(
    params: StreamChatParams,
): Promise<StreamChatResult> {
    const provider = providerForModel(params.model);
    if (provider === "claude") return streamClaude(params);
    if ((provider === "deepseek" || provider === "openrouter" || provider === "ollama")) return streamDeepSeek(params);
    if (provider === "openai") return streamOpenAI(params);
    return streamGemini(params);
}

export async function completeText(params: {
    model: string;
    systemPrompt?: string;
    user: string;
    maxTokens?: number;
    requireComplete?: boolean;
    apiKeys?: UserApiKeys;
}): Promise<string> {
    const provider = providerForModel(params.model);
    if (provider === "claude") return completeClaudeText(params);
    if ((provider === "deepseek" || provider === "openrouter" || provider === "ollama")) return completeDeepSeekText(params);
    if (provider === "openai") return completeOpenAIText(params);
    return completeGeminiText(params);
}
