import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { ASK_EVENT } from "../../shared/ask.ts";
import { QUESTION_TOOL } from "../../shared/question.ts";
import { questionTool } from "./tool.ts";

// The tool with which the model consults the user when in doubt.
export function questions(pi: ExtensionAPI) {
    pi.registerTool(questionTool);

    pi.on("tool_execution_start", ({ toolName }) => {
        if (toolName === QUESTION_TOOL) {
            pi.events.emit(ASK_EVENT, undefined);
        }
    });

    // Without an interface there is nobody to answer.
    pi.on("session_start", (_e, ctx) => {
        if (!ctx.hasUI) {
            pi.setActiveTools(pi.getActiveTools().filter((name) => name !== QUESTION_TOOL));
        }
    });
}
