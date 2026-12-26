import type { SessionEntry } from "@earendil-works/pi-coding-agent";

// Abrir el panel de sesiones (extensión `sesiones`), por el bus de eventos de Pi.
export const SHOW_SESSIONS_EVENT = "qode:show-sessions";

// Más no cabe en ningún sitio, y un primer mensaje puede ser enorme.
const LENGTH = 200;

/** Cómo se llama una sesión: el nombre que le puso el usuario o, si no, su primer mensaje. */
export function sessionTitle(name: string | undefined, firstMessageText: string) {
    return (name || firstMessageText.trim().slice(0, LENGTH)).replace(/\s+/g, " ").trim();
}

/** El primer mensaje con texto del usuario, igual que lo busca Pi en sus listas. */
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
