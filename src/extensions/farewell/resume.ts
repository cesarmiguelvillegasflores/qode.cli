import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { SessionManager } from "@earendil-works/pi-coding-agent";

// Lo que hace falta de la sesión para volver a abrirla.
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
 * El comando que vuelve a abrir la sesión, o undefined si no se guardó. Copia
 * `getResumeArgs()` de Pi, que no se exporta y escribe «pi» en vez de «qode»:
 * compararlas al actualizar Pi.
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
    // Por el ID solo se encuentran los archivos de la carpeta de sesiones.
    const inItsFolder = resolve(dirname(file)) === resolve(session.getSessionDir());
    args.push("--session", inItsFolder ? session.getSessionId() : file);
    return args.map(quoted).join(" ");
}

/**
 * Evita que Pi imprima después su propio comando, que abre pi y no qode: no lo
 * hace con una sesión que no se guarda. Solo al cerrar, cuando ya está escrita.
 */
export function silencePiCommand(session: SavedSession) {
    session.isPersisted = () => false;
}
