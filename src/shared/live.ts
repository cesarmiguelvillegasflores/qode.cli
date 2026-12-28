import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { uptime } from "node:os";
import { join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { ThemeColor } from "@earendil-works/pi-coding-agent";

// The qode's open now, each a process of its own that tells what it is doing in one file, so
// that the others can show it. Written by the `sessions` extension; `workflow` reads it so as not
// to commit or delete under another one's feet.

// "waiting" is for the user: a question, or a turn that failed.
export type LiveState = "idle" | "working" | "waiting";

export interface LiveSession {
    pid: number;
    id: string;
    // The session's file, once it has one.
    file?: string;
    folder: string;
    // The root of its working copy, or the folder without git.
    root: string;
    // The project's main copy: the worktrees of a project share it.
    project: string;
    branch?: string;
    title: string;
    state: LiveState;
    startedAt: number;
    // Where it is, if it runs inside tmux.
    tmux?: { socket: string; pane: string };
}

export const LIVE_EVENT = "qode:live-sessions";

export interface LiveNotice {
    // This project's, this one included, in the order they were opened.
    sessions: readonly (LiveSession & { current: boolean })[];
}

// Go to the one of that process (`sessions` extension).
export const JUMP_EVENT = "qode:jump-session";

export interface JumpNotice {
    pid: number;
}

// The circle of each state: empty with nothing to do, full at work, and in the warning color
// when the user is wanted.
const MARKS: Record<LiveState, [sign: string, color: ThemeColor]> = {
    idle: ["○", "dim"],
    working: ["●", "accent"],
    waiting: ["●", "warning"],
};

export const markOf = (state: LiveState) => MARKS[state];

export const liveFolder = () => join(getAgentDir(), "qode-live");

export function isAlive(pid: number) {
    try {
        process.kill(pid, 0);
        return true;
    } catch (error) {
        return (error as NodeJS.ErrnoException).code === "EPERM";
    }
}

const pathOf = (folder: string, pid: number) => join(folder, `${pid}.json`);

export function saveLive(folder: string, session: LiveSession, now = Date.now()) {
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    const path = pathOf(folder, session.pid);
    // Another process may be reading it.
    writeFileSync(`${path}.tmp`, JSON.stringify({ ...session, at: now }), { mode: 0o600 });
    renameSync(`${path}.tmp`, path);
}

export function removeLive(folder: string, pid: number) {
    rmSync(pathOf(folder, pid), { force: true });
}

function isRecord(value: unknown): value is LiveSession & { at: number } {
    const record = value as Partial<LiveSession & { at: number }> | null;
    return (
        typeof record?.pid === "number" &&
        typeof record.at === "number" &&
        [record.id, record.folder, record.root, record.project, record.title].every((field) => typeof field === "string") &&
        Object.hasOwn(MARKS, record.state ?? "")
    );
}

/**
 * Those open. What a process that ended left behind is deleted: also what was written before the
 * computer started, whose process number is now another's.
 */
export function readLive(folder = liveFolder(), alive = isAlive, started = Date.now() - uptime() * 1000): LiveSession[] {
    let names: string[];
    try {
        names = readdirSync(folder).filter((name) => name.endsWith(".json"));
    } catch {
        return [];
    }
    return names
        .flatMap((name) => {
            try {
                const record: unknown = JSON.parse(readFileSync(join(folder, name), "utf8"));
                if (!isRecord(record)) {
                    return [];
                }
                if (record.at < started || !alive(record.pid)) {
                    rmSync(join(folder, name), { force: true });
                    return [];
                }
                const { at: _at, ...session } = record;
                return [session];
            } catch {
                return [];
            }
        })
        .sort((a, b) => a.startedAt - b.startedAt || a.pid - b.pid);
}

/** The other qode's open in that working copy. */
export function othersIn(root: string, sessions = readLive()) {
    return sessions.filter((session) => session.pid !== process.pid && session.root === root);
}
