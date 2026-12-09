import type { Provider } from "./types";

type TokenCount = number | null | undefined;

const platformBindings: Record<Provider, string> = {
  claude: "ANTHROPIC_API_KEY",
  deepseek: "DEEPSEEK_API_KEY",
  gemini: "GEMINI_API_KEY",
  openai: "OPENAI_API_KEY",
};

export function recordProviderUsage(
  provider: Provider,
  model: string,
  selectedKey: string | null | undefined,
  tokens: { input?: TokenCount; output?: TokenCount; cached?: TokenCount; cacheWrite?: TokenCount; reasoning?: TokenCount },
) {
  const platformKey = process.env[platformBindings[provider]]?.trim();
  const chargeTo = !selectedKey?.trim() || selectedKey.trim() === platformKey ? "platform" : "customer";
  console.info("agd.ai.token_usage", { provider, model, chargeTo, ...tokens });
}
