import type { SessionEntry } from "@earendil-works/pi-coding-agent";
import { resolveLikePi, realPath } from "./paths.ts";

// Lo que el agente editó en la sesión, y por qué.

const FOR_EDITING = new Set(["edit", "write"]);
// Las últimas peticiones que se recuerdan de un archivo, y cuánto de cada mensaje.
const REQUESTS = 3;
const LENGTH = 1500;

// Lo que se habló antes de una edición.
export interface Request {
    user: string;
    agent: string;
}

interface Edit extends Request {
    path: string;
}

// Las que salieron bien, en orden. Lo que cambia con `bash` no se puede saber.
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

/** Los archivos que el agente editó, del último al primero. */
export function editedByAi(entries: readonly SessionEntry[], project: string): string[] {
    return [...new Set(edits(entries, project).map(({ path }) => path).reverse())];
}

/** Lo que se habló antes de cada edición de ese archivo; vacío si el agente no lo editó. */
export function requestsOf(entries: readonly SessionEntry[], project: string, path: string): Request[] {
    const theirMany = edits(entries, project).filter((editing) => editing.path === path);
    const differentOnes = new Map(theirMany.map(({ user, agent }) => [user + "\0" + agent, { user, agent }]));
    return [...differentOnes.values()].slice(-REQUESTS);
}

// Sin enlaces; undefined si no se puede saber.
export function resolveIt(path: string, project: string) {
    try {
        return realPath(resolveLikePi(path, project));
    } catch {
        // Un enlace roto o una dirección que no se entiende.
        return undefined;
    }
}
