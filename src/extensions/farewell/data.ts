import type { SessionEntry } from "@earendil-works/pi-coding-agent";
import { sessionConsumption } from "../../shared/consumption.ts";
import type { SessionConsumption } from "../../shared/consumption.ts";
import { firstMessageOf, sessionTitle } from "../../shared/session.ts";

// What was done in the session, also before resuming it.
export interface Activity {
    // Its name or, without one, the user's first message.
    title?: string | undefined;
    messages: number;
    tools: number;
    consumption: SessionConsumption;
}

// undefined if there was no conversation: there is nothing to sum up.
export function readActivity(
    entries: readonly SessionEntry[],
    name: string | undefined,
): Activity | undefined {
    let messages = 0;
    let replies = 0;
    let tools = 0;
    for (const entry of entries) {
        if (entry.type !== "message") {
            continue;
        }
        const { message } = entry;
        if (message.role === "user") {
            messages++;
        } else if (message.role === "assistant") {
            replies++;
            tools += message.content.filter(({ type }) => type === "toolCall").length;
        }
    }
    return messages + replies === 0
        ? undefined
        : {
              title: sessionTitle(name, firstMessageOf(entries) ?? "") || undefined,
              messages,
              tools,
              consumption: sessionConsumption(entries),
          };
}
