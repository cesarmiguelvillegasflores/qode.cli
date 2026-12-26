import type { Mode } from "../../shared/mode.ts";

// What happens in qode.cli while a lesson lasts: what is seen now and what the user has already
// done. Lessons advance according to this, not to the order things happen in, to keep pace even
// if the user gets ahead or strays.

// What the user has in front: the chat or a pi or qode screen.
export type Screen =
    | "chat"
    | "login"
    | "models"
    | "reasoning"
    | "settings"
    | "sessions"
    | "tree"
    | "mcp"
    | "commands"
    | "shortcuts"
    | "permission"
    | "other";

export type Done =
    | { kind: "screen"; screen: Screen }
    // A message or command sent from the chat.
    | { kind: "sending"; text: string }
    // The agent finished replying.
    | { kind: "reply" }
    | { kind: "model" }
    | { kind: "reasoning" };

// What the user has done since the lesson started, in order.
export class History {
    private readonly doneItems: Done[] = [];

    append(done: Done) {
        this.doneItems.push(done);
    }

    saw(screen: Screen) {
        return this.doneItems.some((h) => h.kind === "screen" && h.screen === screen);
    }

    // Whether they sent something starting like this ("" = anything).
    sending(prefix = "") {
        return this.sendIndex(prefix) >= 0;
    }

    happened(kind: "reply" | "model" | "reasoning") {
        return this.doneItems.some((h) => h.kind === kind);
    }

    // Whether the agent finished replying after a send that starts like this.
    replyAfterSend(prefix = "") {
        const sending = this.sendIndex(prefix);
        return sending >= 0 && this.doneItems.slice(sending + 1).some((h) => h.kind === "reply");
    }

    private sendIndex(prefix: string) {
        return this.doneItems.findIndex((h) => h.kind === "sending" && h.text.trimStart().startsWith(prefix));
    }
}

// The snapshot of each frame.
export interface State {
    screen: Screen;
    // The chat's text (that of the last time it had focus).
    chat: string;
    working: boolean;
    mode: Mode;
    history: History;
}
