import type { SessionInfo } from "@earendil-works/pi-coding-agent";
import { sessionTitle } from "../../shared/session.ts";
import { texts } from "./texts.ts";

export interface Session {
    id: string;
    path: string;
    // El que le puso el usuario. Sin él, el título es su primer mensaje.
    name?: string;
    firstMessageText: string;
    modified: number;
    current: boolean;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** «ahora», «5m», «2h», «3d» o «6w»: hace cuánto fue. */
export function age(date: number, now: number) {
    const does = now - date;
    if (does < MINUTE) return texts().now;
    if (does < HOUR) return `${Math.floor(does / MINUTE)}m`;
    if (does < DAY) return `${Math.floor(does / HOUR)}h`;
    if (does < 14 * DAY) return `${Math.floor(does / DAY)}d`;
    return `${Math.floor(does / (7 * DAY))}w`;
}

/**
 * Solo lo que se enseña: Pi da también todo el texto de cada conversación. La
 * actual va primero, y está aunque Pi aún no la haya guardado (lo hace con la
 * primera respuesta).
 */
export function summarize(savedOnes: readonly SessionInfo[], current: Omit<Session, "current" | "modified">, now: number): Session[] {
    const theirOne = savedOnes.find(({ id }) => id === current.id);
    return [
        { ...current, modified: theirOne?.modified.getTime() ?? now, current: true },
        ...savedOnes
            .filter(({ messageCount, id }) => messageCount > 0 && id !== current.id)
            .map(({ id, path, name, firstMessage, modified }) => ({
                id,
                path: path,
                ...(name !== undefined && { name: name }),
                firstMessageText: sessionTitle(undefined, firstMessage),
                modified: modified.getTime(),
                current: false,
            })),
    ];
}
