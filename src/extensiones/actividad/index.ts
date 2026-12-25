import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { EVENTO_ACTIVIDAD } from "../../comun/actividad.ts";
import type { Actividad, AvisoActividad } from "../../comun/actividad.ts";
import { EVENTO_IDIOMA } from "../../comun/idioma.ts";
import { Seguimiento } from "./seguimiento.ts";
import { textos } from "./textos.ts";

// Dice qué hace el agente mientras trabaja, en vez del «Working» de Pi, con cinco
// estados. Los demás se enteran por `pi.events`: null los representa en el chat.
export function actividad(pi: ExtensionAPI) {
    let escribir = (_mensaje: string | undefined) => {};
    let actual: Actividad | undefined;

    const seguimiento = new Seguimiento((nueva) => {
        actual = nueva;
        escribir(nueva && textos()[nueva]);
        pi.events.emit(EVENTO_ACTIVIDAD, { actividad: nueva } satisfies AvisoActividad);
    });

    pi.events.on(EVENTO_IDIOMA, () => escribir(actual && textos()[actual]));

    pi.on("session_start", (_evento, ctx) => {
        if (ctx.mode === "tui") {
            escribir = (mensaje) => ctx.ui.setWorkingMessage(mensaje);
        }
    });
    pi.on("agent_start", () => seguimiento.empezar());
    pi.on("message_update", ({ assistantMessageEvent: evento }) => {
        if (evento.type === "toolcall_start" || evento.type === "toolcall_delta") {
            const bloque = evento.partial.content[evento.contentIndex];
            // Algún proveedor manda el nombre después de empezar.
            if (bloque?.type === "toolCall" && bloque.name) {
                seguimiento.escribe(bloque.name);
            }
        } else if (evento.type === "text_delta" || evento.type === "thinking_delta") {
            seguimiento.responde();
        }
    });
    pi.on("tool_execution_start", (evento) => seguimiento.usa(evento.toolCallId, evento.toolName));
    pi.on("tool_execution_end", (evento) => seguimiento.acaba(evento.toolCallId));
    pi.on("agent_end", () => seguimiento.terminar());
    pi.on("session_shutdown", () => {
        // Primero deja de escribir: el contexto de esta sesión ya no vale.
        escribir = () => {};
        seguimiento.terminar();
    });
}
