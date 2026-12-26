import type { SessionEntry } from "@earendil-works/pi-coding-agent";
import { sessionConsumption } from "../../shared/consumption.ts";
import type { SessionConsumption } from "../../shared/consumption.ts";
import { firstMessageOf, sessionTitle } from "../../shared/session.ts";

// Lo que se hizo en la sesión, también antes de retomarla.
export interface Activity {
    // Su nombre o, si no tiene, el primer mensaje del usuario.
    title?: string | undefined;
    messages: number;
    tools: number;
    consumption: SessionConsumption;
}

// undefined si no hubo conversación: no hay nada que resumir.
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
