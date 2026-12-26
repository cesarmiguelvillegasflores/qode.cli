import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { esGratis, usoDeAnthropic, usoDeCodex, usoDeOpenRouter } from "./usage.ts";
import type { Uso } from "./usage.ts";

type Modelo = NonNullable<ExtensionContext["model"]>;
type Registro = Pick<ExtensionContext["modelRegistry"], "getApiKeyForProvider" | "isUsingOAuth">;

const ESPERA = 5000;

async function pedir(url: string, cabeceras: Record<string, string>): Promise<unknown> {
    const respuesta = await fetch(url, { headers: cabeceras, signal: AbortSignal.timeout(ESPERA) });
    return respuesta.ok ? respuesta.json() : undefined;
}

// La cuenta de ChatGPT va dentro del token de Codex, como hace Pi.
export function cuentaDeCodex(token: string): string | undefined {
    try {
        const carga = token.split(".")[1];
        const datos = carga ? JSON.parse(Buffer.from(carga, "base64url").toString("utf8")) : undefined;
        const cuenta = datos?.["https://api.openai.com/auth"]?.chatgpt_account_id;
        return typeof cuenta === "string" && cuenta ? cuenta : undefined;
    } catch {
        return undefined;
    }
}

/**
 * El plan cuyo uso se muestra con este modelo: el del proveedor, salvo en
 * OpenRouter, donde con un modelo gratis se cuentan las peticiones gratis.
 */
export function planDe(modelo: Modelo): string {
    return modelo.provider === "openrouter" && esGratis(modelo) ? "openrouter:gratis" : modelo.provider;
}

/** Si el proveedor del modelo sabe informar del uso sin enviar un mensaje. */
export function sePuedeConsultar(modelo: Modelo | undefined, registro: Registro): boolean {
    if (modelo?.provider === "anthropic") return registro.isUsingOAuth(modelo);
    return modelo?.provider === "openai-codex" || modelo?.provider === "openrouter";
}

/**
 * Pregunta al proveedor del modelo cuánto se ha usado del plan, con la misma
 * credencial que usa Pi. Sin red, sin credencial o con una respuesta que no
 * se entiende, devuelve undefined.
 */
export async function consultarUso(modelo: Modelo, registro: Registro, ahora = Date.now()): Promise<Uso | undefined> {
    if (!sePuedeConsultar(modelo, registro)) return undefined;
    const clave = await registro.getApiKeyForProvider(modelo.provider);
    if (!clave) return undefined;
    const autorizacion = { Authorization: `Bearer ${clave}` };

    switch (modelo.provider) {
        case "anthropic":
            // El mismo dato que muestra /usage en Claude Code.
            return usoDeAnthropic(
                await pedir("https://api.anthropic.com/api/oauth/usage", {
                    ...autorizacion,
                    "anthropic-beta": "oauth-2025-04-20",
                }),
            );
        case "openai-codex": {
            const cuenta = cuentaDeCodex(clave);
            const base = (modelo.baseUrl || "https://chatgpt.com/backend-api").replace(/\/+$/, "");
            return usoDeCodex(
                await pedir(`${base}/wham/usage`, { ...autorizacion, ...(cuenta ? { "chatgpt-account-id": cuenta } : {}) }),
                ahora,
            );
        }
        case "openrouter": {
            const base = (modelo.baseUrl || "https://openrouter.ai/api/v1").replace(/\/+$/, "");
            return usoDeOpenRouter(await pedir(`${base}/key`, autorizacion), esGratis(modelo), ahora);
        }
        default:
            return undefined;
    }
}
