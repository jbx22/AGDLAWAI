import { completedClause, ollamaEndpoint } from "../clauseReview";
import { providerForModel } from "./models";
import { readChatCompletionEvents } from "./completionStream";
import type { UserApiKeys } from "./types";
import { recordProviderUsage } from "./usage";
import type {
    LlmMessage,
    NormalizedToolCall,
    NormalizedToolResult,
    OpenAIToolSchema,
    StreamChatParams,
    StreamChatResult,
} from "./types";

const DEEPSEEK_CHAT_URL = "https://api.deepseek.com/chat/completions";
const MAX_OUTPUT_TOKENS = 16384;

type ChatCompletionMessage =
    | { role: "system" | "user" | "assistant"; content: string | null; tool_calls?: ChatToolCall[] }
    | { role: "tool"; tool_call_id: string; content: string };

type ChatToolCall = {
    id: string;
    type: "function";
    function: {
        name: string;
        arguments: string;
    };
};

type ToolCallDelta = {
    index?: number;
    id?: string;
    type?: "function";
    function?: {
        name?: string;
        arguments?: string;
    };
};

type DeepSeekUsage = {
    prompt_tokens?: number;
    completion_tokens?: number;
    prompt_cache_hit_tokens?: number;
    completion_tokens_details?: { reasoning_tokens?: number };
};

function trackUsage(model: string, key: string | null | undefined, usage: DeepSeekUsage) {
    recordProviderUsage(providerForModel(model), model, key, {
        input: usage.prompt_tokens,
        output: usage.completion_tokens,
        cached: usage.prompt_cache_hit_tokens,
        reasoning: usage.completion_tokens_details?.reasoning_tokens,
    });
}

type ChatStreamEvent = {
    error?: unknown;
    usage?: DeepSeekUsage | null;
    choices?: {
        finish_reason?: string | null;
        delta?: {
            content?: string | null;
            reasoning_content?: string | null;
            tool_calls?: ToolCallDelta[];
        };
    }[];
};

type ChatCompletionResponse = {
    usage?: DeepSeekUsage;
    choices?: {
        finish_reason?: string;
        message?: {
            content?: string | null;
            reasoning_content?: string | null;
        };
    }[];
};

function connection(model: string, keys?: UserApiKeys) {
    if (model === "openrouter/auto") {
        if (!keys?.openrouter?.trim()) throw Error("Personal OpenRouter key required");
        return {url:"https://openrouter.ai/api/v1/chat/completions",key:keys.openrouter,model};
    }
    if (model === "ollama-local") {
        const url = ollamaEndpoint(process.env.AGD_OLLAMA_URL);
        const localModel = process.env.AGD_OLLAMA_MODEL?.trim();
        if (!url || !localModel) throw Error("Local model unavailable");
        return {url,key:"",model:localModel};
    }
    const key = keys?.deepseek?.trim() || process.env.DEEPSEEK_API_KEY?.trim();
    if (!key) throw Error("DeepSeek key required");
    // Keep the model ID saved in AGD chats while using the provider's current Flash ID.
    return {url:DEEPSEEK_CHAT_URL, key, model: model === "deepseek-v4-flash" ? "deepseek-flash" : model};
}

function toMessages(systemPrompt: string, messages: LlmMessage[]): ChatCompletionMessage[] {
    const out: ChatCompletionMessage[] = [];
    if (systemPrompt.trim()) out.push({ role: "system", content: systemPrompt });
    for (const message of messages) {
        out.push({ role: message.role, content: message.content });
    }
    return out;
}

function parseToolCall(call: ChatToolCall): NormalizedToolCall {
    let input: Record<string, unknown> = {};
    try {
        const parsed = JSON.parse(call.function.arguments || "{}");
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            input = parsed as Record<string, unknown>;
        }
    } catch {
        input = {};
    }

    return {
        id: call.id,
        name: call.function.name,
        input,
    };
}

function createToolAccumulator() {
    const calls: ChatToolCall[] = [];
    const started = new Set<number>();

    return {
        add(delta: ToolCallDelta, onStart?: (call: NormalizedToolCall) => void) {
            const index = delta.index ?? calls.length;
            calls[index] ??= {
                id: delta.id ?? `tool_call_${index}`,
                type: "function",
                function: { name: "", arguments: "" },
            };

            const current = calls[index];
            if (delta.id) current.id = delta.id;
            if (delta.type === "function") current.type = "function";
            if (delta.function?.name) current.function.name += delta.function.name;
            if (delta.function?.arguments) {
                current.function.arguments += delta.function.arguments;
            }

            if (!started.has(index) && current.function.name) {
                started.add(index);
                onStart?.(parseToolCall(current));
            }
        },
        list() {
            return calls.filter((call) => call.id && call.function.name);
        },
    };
}

async function createChatCompletion(params: {
    model: string;
    messages: ChatCompletionMessage[];
    tools?: OpenAIToolSchema[];
    stream?: boolean;
    maxTokens?: number;
    enableThinking?: boolean;
    connection: ReturnType<typeof connection>;
}): Promise<Response> {
    const response = await fetch(params.connection.url, {
        redirect: "error", signal: AbortSignal.timeout(120000),
        method: "POST",
        headers: {
            ...(params.connection.key ? {Authorization:"Bearer " + params.connection.key} : {}),
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            model: params.connection.model,
            messages: params.messages,
            tools: params.tools?.length ? params.tools : undefined,
            stream: params.stream,
            max_tokens: params.maxTokens ?? MAX_OUTPUT_TOKENS,
            thinking: params.connection.url === DEEPSEEK_CHAT_URL && params.enableThinking ? { type: "enabled" } : undefined,
            reasoning_effort: params.connection.url === DEEPSEEK_CHAT_URL && params.enableThinking ? "medium" : undefined,
        }),
    });

    if (!response.ok) {
        const err = new Error(
            `Model request failed (${response.status})`,
        );
        (err as { status?: number }).status = response.status;
        throw err;
    }

    return response;
}

export async function streamDeepSeek(
    params: StreamChatParams,
): Promise<StreamChatResult> {
    const {
        model,
        systemPrompt,
        tools = [],
        callbacks = {},
        runTools,
        apiKeys,
        enableThinking,
    } = params;
    const maxIter = params.maxIterations ?? 10;
    const upstream = connection(model,apiKeys);
    const messages = toMessages(systemPrompt, params.messages);
    let fullText = "";

    for (let iter = 0; iter < maxIter; iter++) {
        const response = await createChatCompletion({
            model,
            messages,
            tools,
            stream: true,
            enableThinking: !!enableThinking,
            connection: upstream,
        });
        if (!response.body) throw new Error("DeepSeek response had no body");

        const accumulator = createToolAccumulator();
        let turnText = "";
        let sawReasoning = false;

        for await (const event of readChatCompletionEvents<ChatStreamEvent>(response.body)) {
            if (event.usage) trackUsage(model, upstream.key, event.usage);
            const choice = event.choices?.[0];
            if (event.error || (choice?.finish_reason && !["stop", "tool_calls"].includes(choice.finish_reason))) {
                throw new Error("Model stream was interrupted");
            }
            const delta = choice?.delta;
            if (!delta) continue;

            if (typeof delta.reasoning_content === "string") {
                sawReasoning = true;
                callbacks.onReasoningDelta?.(delta.reasoning_content);
            }

            if (typeof delta.content === "string") {
                turnText += delta.content;
                callbacks.onContentDelta?.(delta.content);
            }

            for (const toolDelta of delta.tool_calls ?? []) {
                accumulator.add(toolDelta, callbacks.onToolCallStart);
            }
        }

        if (sawReasoning) callbacks.onReasoningBlockEnd?.();

        fullText += turnText;
        const toolCalls = accumulator.list();
        if (!toolCalls.length || !runTools) {
            break;
        }

        messages.push({
            role: "assistant",
            content: turnText || null,
            tool_calls: toolCalls,
        });
        const results = await runTools(toolCalls.map(parseToolCall));
        for (const result of results) {
            messages.push({
                role: "tool",
                tool_call_id: result.tool_use_id,
                content: result.content,
            });
        }
    }

    return { fullText };
}

export async function completeDeepSeekText(params: {
    model: string;
    systemPrompt?: string;
    user: string;
    maxTokens?: number;
    apiKeys?: UserApiKeys;
    requireComplete?: boolean;
}): Promise<string> {
    const response = await createChatCompletion({
        model: params.model,
        messages: toMessages(params.systemPrompt ?? "", [
            { role: "user", content: params.user },
        ]),
        maxTokens: params.maxTokens ?? 512,
        connection: connection(params.model,params.apiKeys),
    });
    const json = (await response.json()) as ChatCompletionResponse;
    if (json.usage) trackUsage(params.model, connection(params.model,params.apiKeys).key, json.usage);
    if (params.requireComplete) return completedClause(json.choices?.[0]) ?? "";
    return json.choices?.[0]?.message?.content ?? "";
}

export type { NormalizedToolResult };
