import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { modeloReal } from "../../comun/modelo.ts";

export interface Pedido {
    sistema: string;
    mensaje: string;
}

/**
 * Se lo pide al modelo del usuario, aparte: no entra en la conversación ni interrumpe al
 * agente. Da el texto según llega, y falla si el modelo falla. undefined sin modelo.
 */
export function consultar(ctx: ExtensionContext, { sistema, mensaje }: Pedido, signal: AbortSignal) {
    const modelo = modeloReal(ctx);
    if (!modelo || !ctx.modelRegistry.hasConfiguredAuth(modelo)) {
        return undefined;
    }
    const respuesta = ctx.modelRegistry.streamSimple(
        modelo,
        { systemPrompt: sistema, messages: [{ role: "user", content: mensaje, timestamp: Date.now() }] },
        { signal },
    );
    return (async function* () {
        for await (const evento of respuesta) {
            if (evento.type === "text_delta") {
                yield evento.delta;
            } else if (evento.type === "error") {
                throw new Error(evento.error.errorMessage ?? evento.reason);
            }
        }
    })();
}
