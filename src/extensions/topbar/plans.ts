import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { isFree, anthropicUsage, codexUsage, openRouterUsage } from "./usage.ts";
import type { Usage } from "./usage.ts";

type Model = NonNullable<ExtensionContext["model"]>;
type Registry = Pick<ExtensionContext["modelRegistry"], "getApiKeyForProvider" | "isUsingOAuth">;

const WAITING = 5000;

async function ask(url: string, headers: Record<string, string>): Promise<unknown> {
    const reply = await fetch(url, { headers: headers, signal: AbortSignal.timeout(WAITING) });
    return reply.ok ? reply.json() : undefined;
}

// The ChatGPT account goes inside the Codex token, as pi does.
export function codexAccount(token: string): string | undefined {
    try {
        const load = token.split(".")[1];
        const data = load ? JSON.parse(Buffer.from(load, "base64url").toString("utf8")) : undefined;
        const counter = data?.["https://api.openai.com/auth"]?.chatgpt_account_id;
        return typeof counter === "string" && counter ? counter : undefined;
    } catch {
        return undefined;
    }
}

/**
 * The plan whose usage is shown with this model: the provider's, except on OpenRouter, where
 * with a free model the free requests are counted.
 */
export function planOf(model: Model): string {
    return model.provider === "openrouter" && isFree(model) ? "openrouter:gratis" : model.provider;
}

/** Whether the model's provider can report usage without sending a message. */
export function canBeQueried(model: Model | undefined, log: Registry): boolean {
    if (model?.provider === "anthropic") return log.isUsingOAuth(model);
    return model?.provider === "openai-codex" || model?.provider === "openrouter";
}

/**
 * Asks the model's provider how much of the plan has been used, with the same credential pi
 * uses. Without network, without a credential or with a reply that is not understood, returns
 * undefined.
 */
export async function queryUsage(model: Model, log: Registry, now = Date.now()): Promise<Usage | undefined> {
    if (!canBeQueried(model, log)) return undefined;
    const settingKey = await log.getApiKeyForProvider(model.provider);
    if (!settingKey) return undefined;
    const authorization = { Authorization: `Bearer ${settingKey}` };

    switch (model.provider) {
        case "anthropic":
            // The same datum /usage shows in Claude Code.
            return anthropicUsage(
                await ask("https://api.anthropic.com/api/oauth/usage", {
                    ...authorization,
                    "anthropic-beta": "oauth-2025-04-20",
                }),
            );
        case "openai-codex": {
            const counter = codexAccount(settingKey);
            const base = (model.baseUrl || "https://chatgpt.com/backend-api").replace(/\/+$/, "");
            return codexUsage(
                await ask(`${base}/wham/usage`, { ...authorization, ...(counter ? { "chatgpt-account-id": counter } : {}) }),
                now,
            );
        }
        case "openrouter": {
            const base = (model.baseUrl || "https://openrouter.ai/api/v1").replace(/\/+$/, "");
            return openRouterUsage(await ask(`${base}/key`, authorization), isFree(model), now);
        }
        default:
            return undefined;
    }
}
