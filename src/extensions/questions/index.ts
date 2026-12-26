import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { HERRAMIENTA_PREGUNTA } from "../../shared/question.ts";
import { herramientaPregunta } from "./tool.ts";

// La herramienta con la que el modelo consulta al usuario cuando duda.
export function preguntas(pi: ExtensionAPI) {
    pi.registerTool(herramientaPregunta);

    // Sin interfaz no hay quien responda.
    pi.on("session_start", (_e, ctx) => {
        if (!ctx.hasUI) {
            pi.setActiveTools(pi.getActiveTools().filter((nombre) => nombre !== HERRAMIENTA_PREGUNTA));
        }
    });
}
