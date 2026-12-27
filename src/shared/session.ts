import { SessionManager } from "@earendil-works/pi-coding-agent";
import type { ExtensionContext, SessionEntry } from "@earendil-works/pi-coding-agent";

// Open the sessions panel (`sessions` extension), through pi's event bus.
export const SHOW_SESSIONS_EVENT = "qode:show-sessions";

// More does not fit anywhere, and a first message can be huge.
const LENGTH = 200;

// The sessions folder, only if it is not the default one of the current project (--session-dir).
export function customFolder(ctx: Pick<ExtensionContext, "cwd" | "sessionManager">) {
    const folder = ctx.sessionManager.getSessionDir();
    return folder && folder !== SessionManager.create(ctx.cwd).getSessionDir() ? folder : undefined;
}

/** What a session is called: the name the user gave it or, failing that, its first message. */
export function sessionTitle(name: string | undefined, firstMessageText: string) {
    return (name || firstMessageText.trim().slice(0, LENGTH)).replace(/\s+/g, " ").trim();
}

/** The user's first message with text, just as pi looks for it in its lists. */
export function firstMessageOf(entries: readonly SessionEntry[]): string | undefined {
    for (const entry of entries) {
        if (entry.type !== "message" || entry.message.role !== "user") {
            continue;
        }
        const { content } = entry.message;
        const text =
            typeof content === "string"
                ? content
                : content.map((part) => (part.type === "text" ? part.text : "")).join(" ");
        if (text.trim() !== "") {
            return text;
        }
    }
    return undefined;
}
