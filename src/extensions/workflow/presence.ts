import { mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { uptime } from "node:os";
import { join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { isAlive } from "../../shared/alive.ts";
import { topOf } from "../../shared/worktrees.ts";

// Which folder each open qode works in, one file per process, so that none commits or deletes
// under another one's feet.

export interface Presence {
    pid: number;
    // The root of its working copy, or the folder without git.
    root: string;
}

const folderOf = () => join(getAgentDir(), "qode-live");

export function savePresence({ pid, root }: Presence, folder = folderOf(), now = Date.now()) {
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    const path = join(folder, `${pid}.json`);
    // Another process may be reading it.
    writeFileSync(`${path}.tmp`, JSON.stringify({ pid, root, at: now }), { mode: 0o600 });
    renameSync(`${path}.tmp`, path);
}

export function removePresence(pid: number, folder = folderOf()) {
    rmSync(join(folder, `${pid}.json`), { force: true });
}

/**
 * Those open. What a process that ended left behind is deleted: also what was written before the
 * computer started, whose process number is now another's.
 */
export function readPresences(folder = folderOf(), alive = isAlive, started = Date.now() - uptime() * 1000): Presence[] {
    let names: string[];
    try {
        names = readdirSync(folder).filter((name) => name.endsWith(".json"));
    } catch {
        return [];
    }
    return names.flatMap((name) => {
        try {
            const { pid, root, at } = JSON.parse(readFileSync(join(folder, name), "utf8"));
            if (typeof pid !== "number" || typeof root !== "string" || typeof at !== "number") {
                return [];
            }
            if (at < started || !alive(pid)) {
                rmSync(join(folder, name), { force: true });
                return [];
            }
            return [{ pid, root }];
        } catch {
            return [];
        }
    });
}

/** Whether another open qode works in that working copy. */
export function isShared(root: string, presences = readPresences()) {
    return presences.some((other) => other.pid !== process.pid && other.root === root);
}

export function presence(pi: ExtensionAPI) {
    let current = 0;

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        const own = ++current;
        // Without waiting: pi waits for the start of the session before showing it.
        void (async () => {
            const root = (await topOf(pi.exec.bind(pi), ctx.cwd)) ?? realpathSync(ctx.cwd);
            if (own === current) {
                savePresence({ pid: process.pid, root });
            }
        })().catch(() => {});
    });
    pi.on("session_shutdown", () => {
        current++;
        try {
            removePresence(process.pid);
        } catch {}
    });
}
