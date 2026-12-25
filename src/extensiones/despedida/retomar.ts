import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { SessionManager } from "@earendil-works/pi-coding-agent";

// Lo que hace falta de la sesión para volver a abrirla.
export type SesionGuardada = Pick<
    SessionManager,
    "isPersisted" | "getSessionFile" | "getSessionId" | "getSessionDir" | "getCustomSessionDir"
>;

function entreComillas(valor: string) {
    return valor !== "" && !/[^a-zA-Z0-9_\-./~:@]/.test(valor)
        ? valor
        : `'${valor.replace(/'/g, `'\\''`)}'`;
}

/**
 * El comando que vuelve a abrir la sesión, o undefined si no se guardó. Copia
 * `getResumeArgs()` de Pi, que no se exporta y escribe «pi» en vez de «qode»:
 * compararlas al actualizar Pi.
 */
export function comandoParaRetomar(
    sesion: SesionGuardada,
    carpetaDeAgente = getAgentDir(),
): string | undefined {
    const archivo = sesion.isPersisted() ? sesion.getSessionFile() : undefined;
    if (!archivo || !existsSync(archivo)) {
        return undefined;
    }
    const argumentos = ["qode"];
    if (resolve(carpetaDeAgente) !== join(homedir(), ".pi", "agent")) {
        argumentos.push("--agent-dir", resolve(carpetaDeAgente));
    }
    const carpetaPropia = sesion.getCustomSessionDir();
    if (carpetaPropia) {
        argumentos.push("--session-dir", carpetaPropia);
    }
    // Por el ID solo se encuentran los archivos de la carpeta de sesiones.
    const enSuCarpeta = resolve(dirname(archivo)) === resolve(sesion.getSessionDir());
    argumentos.push("--session", enSuCarpeta ? sesion.getSessionId() : archivo);
    return argumentos.map(entreComillas).join(" ");
}

/**
 * Evita que Pi imprima después su propio comando, que abre pi y no qode: no lo
 * hace con una sesión que no se guarda. Solo al cerrar, cuando ya está escrita.
 */
export function callarComandoDePi(sesion: SesionGuardada) {
    sesion.isPersisted = () => false;
}
