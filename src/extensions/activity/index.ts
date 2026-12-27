import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { ACTIVITY_EVENT } from "../../shared/activity.ts";
import type { Activity, ActivityNotice } from "../../shared/activity.ts";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import { Tracking } from "./tracking.ts";
import { texts } from "./texts.ts";

// Says what the agent is doing while it works, instead of pi's "Working", with five states. The
// others learn it through `pi.events`: null acts it out in the chat.
export function activity(pi: ExtensionAPI) {
    let write = (_message: string | undefined) => {};
    let current: Activity | undefined;

    const tracking = new Tracking((next) => {
        current = next;
        write(next && texts()[next]);
        pi.events.emit(ACTIVITY_EVENT, { activity: next } satisfies ActivityNotice);
    });

    pi.events.on(LANGUAGE_EVENT, () => write(current && texts()[current]));

    pi.on("session_start", (_event, ctx) => {
        if (ctx.mode === "tui") {
            write = (message) => ctx.ui.setWorkingMessage(message);
        }
    });
    pi.on("agent_start", () => tracking.start());
    pi.on("message_update", ({ assistantMessageEvent: event }) => {
        if (event.type === "toolcall_start" || event.type === "toolcall_delta") {
            const block = event.partial.content[event.contentIndex];
            // Some providers send the name after starting.
            if (block?.type === "toolCall" && block.name) {
                tracking.writes(block.name);
            }
        } else if (event.type === "text_delta" || event.type === "thinking_delta") {
            tracking.answers();
        }
    });
    pi.on("tool_execution_start", (event) => tracking.uses(event.toolCallId, event.toolName));
    pi.on("tool_execution_end", (event) => tracking.ends(event.toolCallId));
    pi.on("agent_end", () => tracking.terminate());
    pi.on("session_shutdown", () => {
        // First stop writing: this session's context is no longer valid.
        write = () => {};
        tracking.terminate();
    });
}
