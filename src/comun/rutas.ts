import { lstatSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

// Mismas reglas que resolvePath() de Pi, que no la exporta: si se apartan, se
// comprobaría una ruta distinta de la que Pi escribe.
export function resolverComoPi(ruta: string, proyecto: string) {
    if (ruta === "~") {
        return homedir();
    }
    if (ruta.startsWith("~/") || (sep === "\\" && ruta.startsWith("~\\"))) {
        return join(homedir(), ruta.slice(2));
    }
    return resolve(proyecto, ruta.startsWith("file://") ? fileURLToPath(ruta) : ruta);
}

// Desde el proyecto, o entera si está fuera.
export function rutaVisible(ruta: string, proyecto: string) {
    const relativa = relative(proyecto, ruta);
    return relativa.startsWith("..") ? ruta : relativa;
}

export function existe(ruta: string) {
    return lstatSync(ruta, { throwIfNoEntry: false }) !== undefined;
}

// Sigue los enlaces simbólicos. De lo que aún no existe, resuelve la carpeta
// existente más cercana. Falla con un enlace roto: escribir en él crearía su
// destino, que puede estar en cualquier lugar.
export function rutaReal(ruta: string): string {
    if (existe(ruta)) {
        return realpathSync(ruta);
    }
    return join(rutaReal(dirname(ruta)), basename(ruta));
}
