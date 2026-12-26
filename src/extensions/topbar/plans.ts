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

// La cuenta de ChatGPT va dentro del token de Codex, como hace Pi.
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
 * El plan cuyo uso se muestra con este modelo: el del proveedor, salvo en
 * OpenRouter, donde con un modelo gratis se cuentan las peticiones gratis.
 */
export function planOf(model: Model): string {
    return model.provider === "openrouter" && isFree(model) ? "openrouter:gratis" : model.provider;
}

/** Si el proveedor del modelo sabe informar del uso sin enviar un mensaje. */
export function canBeQueried(model: Model | undefined, log: Registry): boolean {
    if (model?.provider === "anthropic") return log.isUsingOAuth(model);
    return model?.provider === "openai-codex" || model?.provider === "openrouter";
}

/**
 * Pregunta al proveedor del modelo cuánto se ha usado del plan, con la misma
 * credencial que usa Pi. Sin red, sin credencial o con una respuesta que no
 * se entiende, devuelve undefined.
 */
export async function queryUsage(model: Model, log: Registry, now = Date.now()): Promise<Usage | undefined> {
    if (!canBeQueried(model, log)) return undefined;
    const settingKey = await log.getApiKeyForProvider(model.provider);
    if (!settingKey) return undefined;
    const authorization = { Authorization: `Bearer ${settingKey}` };

    switch (model.provider) {
        case "anthropic":
            // El mismo dato que muestra /usage en Claude Code.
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
