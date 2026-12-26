import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CURRENT_SESSION_VERSION, SessionManager } from "@earendil-works/pi-coding-agent";
import type { ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { carryMode, currentMode, takeCarriedMode } from "../../shared/mode.ts";

// Pi's session is tied to its folder: to work in a worktree the conversation moves to a session
// of that folder, which runs the extensions again there.

// The sessions folder, only if it is not the default one of the current project (--session-dir).
export function customFolder(ctx: ExtensionCommandContext) {
    const folder = ctx.sessionManager.getSessionDir();
    return folder && folder !== SessionManager.create(ctx.cwd).getSessionDir() ? folder : undefined;
}

// A copy of this conversation in `folder`.
export function copySession(ctx: ExtensionCommandContext, folder: string, name: string) {
    const source = ctx.sessionManager.getSessionFile();
    if (!source) {
        throw new Error("This conversation is not saved.");
    }
    const copy = SessionManager.forkFrom(source, folder, customFolder(ctx));
    copy.appendSessionInfo(name);
    return copy.getSessionFile()!;
}

// The latest session of `folder` or, if there is none, a new empty one.
export async function sessionIn(ctx: ExtensionCommandContext, folder: string) {
    const custom = customFolder(ctx);
    const [latest] = await SessionManager.list(folder, custom);
    if (latest) {
        return latest.path;
    }
    // Pi only writes a session once something is said in it, and switching needs the file.
    const dir = custom ?? SessionManager.create(folder).getSessionDir();
    const id = randomUUID();
    const timestamp = new Date().toISOString();
    const path = join(dir, `${timestamp.replace(/[:.]/g, "-")}_${id}.jsonl`);
    mkdirSync(dir, { recursive: true });
    const header = { type: "session", version: CURRENT_SESSION_VERSION, id, timestamp, cwd: folder };
    writeFileSync(path, `${JSON.stringify(header)}\n`, { flag: "wx" });
    return path;
}

// What runs in the session switched to.
export type Then = NonNullable<NonNullable<Parameters<ExtensionCommandContext["switchSession"]>[1]>["withSession"]>;

// Switches to a session of another folder, keeping the mode, and goes on there.
export async function switchTo(
    ctx: ExtensionCommandContext,
    path: string,
    then: Then,
) {
    carryMode(currentMode());
    try {
        await ctx.switchSession(path, { withSession: then });
    } finally {
        // Nothing to carry if it was not started.
        takeCarriedMode();
    }
}
