import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { realModel } from "../../shared/model.ts";

export interface Ask {
    system: string;
    message: string;
}

/**
 * Se lo pide al modelo del usuario, aparte: no entra en la conversación ni interrumpe al
 * agente. Da el texto según llega, y falla si el modelo falla. undefined sin modelo.
 */
export function query(ctx: ExtensionContext, { system, message }: Ask, signal: AbortSignal) {
    const model = realModel(ctx);
    if (!model || !ctx.modelRegistry.hasConfiguredAuth(model)) {
        return undefined;
    }
    const reply = ctx.modelRegistry.streamSimple(
        model,
        { systemPrompt: system, messages: [{ role: "user", content: message, timestamp: Date.now() }] },
        { signal },
    );
    return (async function* () {
        for await (const event of reply) {
            if (event.type === "text_delta") {
                yield event.delta;
            } else if (event.type === "error") {
                throw new Error(event.error.errorMessage ?? event.reason);
            }
        }
    })();
}
