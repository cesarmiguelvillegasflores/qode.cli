import type { LiveSession } from "../../shared/live.ts";
import { sessionTitle } from "../../shared/session.ts";
import type { Saved } from "./project.ts";
import { texts } from "./texts.ts";

export interface Session {
    id: string;
    path: string;
    // The one the user gave it. Without it, the title is its first message.
    name?: string;
    firstMessageText: string;
    modified: number;
    current: boolean;
    // That of its working copy, if it is not the current one.
    branch?: string;
    // That worktree was deleted, and `branch` is its name.
    deleted?: boolean;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "now", "5m", "2h", "3d" or "6w": how long ago it was. */
export function age(date: number, now: number) {
    const does = now - date;
    if (does < MINUTE) return texts().now;
    if (does < HOUR) return `${Math.floor(does / MINUTE)}m`;
    if (does < DAY) return `${Math.floor(does / HOUR)}h`;
    if (does < 14 * DAY) return `${Math.floor(does / DAY)}d`;
    return `${Math.floor(does / (7 * DAY))}w`;
}

/**
 * Only what is shown: pi also gives all the text of each conversation. The current one goes
 * first, and is there even if pi has not saved it yet (it does with the first reply). So are
 * those open in another terminal (`others`), which can be gone to.
 */
export function summarize(
    savedOnes: readonly Saved[],
    current: Omit<Session, "current" | "modified">,
    now: number,
    others: readonly LiveSession[] = [],
): Session[] {
    const theirOne = savedOnes.find(({ id }) => id === current.id);
    const unsaved = others
        .filter((other) => !savedOnes.some(({ id, messageCount }) => id === other.id && messageCount > 0))
        .map(({ id, file, title, startedAt, branch }) => ({
            id,
            path: file ?? "",
            firstMessageText: title,
            modified: startedAt,
            current: false,
            ...(branch !== undefined && { branch }),
        }));
    return [
        { ...current, modified: theirOne?.modified.getTime() ?? now, current: true },
        ...unsaved,
        ...savedOnes
            .filter(({ messageCount, id }) => messageCount > 0 && id !== current.id)
            .map(({ id, path, name, firstMessage, modified, branch, gone }) => ({
                id,
                path: path,
                ...(name !== undefined && { name: name }),
                firstMessageText: sessionTitle(undefined, firstMessage),
                modified: modified.getTime(),
                current: false,
                ...(branch !== undefined && { branch }),
                ...(gone && { deleted: true }),
            })),
    ];
}
