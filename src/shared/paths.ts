import { lstatSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

// Mismas reglas que resolvePath() de Pi, que no la exporta: si se apartan, se
// comprobaría una ruta distinta de la que Pi escribe.
export function resolveLikePi(path: string, project: string) {
    if (path === "~") {
        return homedir();
    }
    if (path.startsWith("~/") || (sep === "\\" && path.startsWith("~\\"))) {
        return join(homedir(), path.slice(2));
    }
    return resolve(project, path.startsWith("file://") ? fileURLToPath(path) : path);
}

// Desde el proyecto, o entera si está fuera.
export function visiblePath(path: string, project: string) {
    const relativeOne = relative(project, path);
    return relativeOne.startsWith("..") ? path : relativeOne;
}

export function exists(path: string) {
    return lstatSync(path, { throwIfNoEntry: false }) !== undefined;
}

// Sigue los enlaces simbólicos. De lo que aún no existe, resuelve la carpeta
// existente más cercana. Falla con un enlace roto: escribir en él crearía su
// destino, que puede estar en cualquier lugar.
export function realPath(path: string): string {
    if (exists(path)) {
        return realpathSync(path);
    }
    return join(realPath(dirname(path)), basename(path));
}
