import type { SessionEntry } from "@earendil-works/pi-coding-agent";
import { resolveLikePi, realPath } from "./paths.ts";
import { SUBAGENT_TOOL } from "./subagents.ts";
import type { Run } from "./subagents.ts";

// What the agent edited in the session, and why.

const FOR_EDITING = new Set(["edit", "write"]);
// The last requests remembered for a file, and how much of each message.
const REQUESTS = 3;
const LENGTH = 1500;

// What was said before an edit.
export interface Request {
    user: string;
    agent: string;
}

interface Edit extends Request {
    path: string;
}

// The ones that went well, in order. What changes through `bash` cannot be known.
function edits(entries: readonly SessionEntry[], project: string): Edit[] {
    const requestedOnes = new Map<string, Edit>();
    const doneOnes: Edit[] = [];
    let user = "";
    let agent = "";
    for (const entry of entries) {
        if (entry.type !== "message") {
            continue;
        }
        const { message } = entry;
        if (message.role === "user") {
            user = textOf(message.content);
            agent = "";
        } else if (message.role === "assistant") {
            agent = textOf(message.content) || agent;
            for (const part of message.content) {
                if (part.type === "toolCall" && FOR_EDITING.has(part.name)) {
                    const path: unknown = part.arguments.path;
                    if (typeof path === "string") {
                        requestedOnes.set(part.id, { path, user, agent });
                    }
                }
            }
        } else if (message.role === "toolResult" && !message.isError) {
            // What a subagent edited is told in the result, not asked for in this conversation.
            const runs: unknown = message.toolName === SUBAGENT_TOOL ? (message.details as { runs?: unknown })?.runs : [];
            for (const run of Array.isArray(runs) ? (runs as Run[]) : []) {
                for (const written of run.edited ?? []) {
                    const path = resolveIt(written, project);
                    if (path !== undefined) {
                        doneOnes.push({ path, user, agent });
                    }
                }
            }
            const requestedOne = requestedOnes.get(message.toolCallId);
            const path = requestedOne && resolveIt(requestedOne.path, project);
            if (requestedOne && path !== undefined) {
                doneOnes.push({ ...requestedOne, path });
            }
        }
    }
    return doneOnes;
}

function textOf(content: string | readonly { type: string; text?: string }[]) {
    const text =
        typeof content === "string"
            ? content
            : content.flatMap(({ type, text }) => (type === "text" && text ? [text] : [])).join("\n");
    return text.trim().slice(0, LENGTH);
}

/** The files the agent edited, from last to first. */
export function editedByAi(entries: readonly SessionEntry[], project: string): string[] {
    return [...new Set(edits(entries, project).map(({ path }) => path).reverse())];
}

/** What was said before each edit of that file; empty if the agent did not edit it. */
export function requestsOf(entries: readonly SessionEntry[], project: string, path: string): Request[] {
    const theirMany = edits(entries, project).filter((editing) => editing.path === path);
    const differentOnes = new Map(theirMany.map(({ user, agent }) => [user + "\0" + agent, { user, agent }]));
    return [...differentOnes.values()].slice(-REQUESTS);
}

// Without links; undefined if it cannot be known.
export function resolveIt(path: string, project: string) {
    try {
        return realPath(resolveLikePi(path, project));
    } catch {
        // A broken link or an address that is not understood.
        return undefined;
    }
}
