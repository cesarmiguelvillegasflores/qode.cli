import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { SessionManager } from "@earendil-works/pi-coding-agent";

// What is needed of the session to open it again.
export type SavedSession = Pick<
    SessionManager,
    "isPersisted" | "getSessionFile" | "getSessionId" | "getSessionDir" | "getCustomSessionDir"
>;

function quoted(value: string) {
    return value !== "" && !/[^a-zA-Z0-9_\-./~:@]/.test(value)
        ? value
        : `'${value.replace(/'/g, `'\\''`)}'`;
}

/**
 * The command that reopens the session, or undefined if it was not saved. It copies pi's
 * `getResumeArgs()`, which is not exported and writes "pi" instead of "qode": compare them when
 * updating pi.
 */
export function resumeCommand(
    session: SavedSession,
    agentFolder = getAgentDir(),
): string | undefined {
    const file = session.isPersisted() ? session.getSessionFile() : undefined;
    if (!file || !existsSync(file)) {
        return undefined;
    }
    const args = ["qode"];
    if (resolve(agentFolder) !== join(homedir(), ".pi", "agent")) {
        args.push("--agent-dir", resolve(agentFolder));
    }
    const ownFolder = session.getCustomSessionDir();
    if (ownFolder) {
        args.push("--session-dir", ownFolder);
    }
    // By ID only the files in the sessions folder are found.
    const inItsFolder = resolve(dirname(file)) === resolve(session.getSessionDir());
    args.push("--session", inItsFolder ? session.getSessionId() : file);
    return args.map(quoted).join(" ");
}

/**
 * Keeps pi from printing its own command afterwards, which opens pi and not qode: it does not
 * for a session that is not saved. Only on closing, when it is already written.
 */
export function silencePiCommand(session: SavedSession) {
    session.isPersisted = () => false;
}
