import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { QUESTION_TOOL } from "../../shared/question.ts";
import { questionTool } from "./tool.ts";

// La herramienta con la que el modelo consulta al usuario cuando duda.
export function questions(pi: ExtensionAPI) {
    pi.registerTool(questionTool);

    // Sin interfaz no hay quien responda.
    pi.on("session_start", (_e, ctx) => {
        if (!ctx.hasUI) {
            pi.setActiveTools(pi.getActiveTools().filter((name) => name !== QUESTION_TOOL));
        }
    });
}
