import type { AgentSession } from "@earendil-works/pi-coding-agent";

export function help() {
    console.log("/help: show commands");
    console.log("/exit: close qode.cli");
    console.log("/tools: show tools");
}

export function exit() {
    console.log("Thanks for using qode.cli");
}

export function tools(session: AgentSession) {
    for (const t of session.getActiveToolNames()) {
        console.log(`- ${t}`);
    }
}
