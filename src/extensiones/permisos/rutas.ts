import { lstatSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export type Ubicacion =
    | { tipo: "dentro" | "fuera"; destino: string }
    // No se pudo comprobar: debe tratarse con la misma cautela que "fuera".
    | { tipo: "incierta" };

// Mismas reglas que resolvePath() de Pi, que no la exporta: si se apartan, se
// comprobaría una ruta distinta de la que Pi escribe.
function resolverComoPi(ruta: string, proyecto: string) {
    if (ruta === "~") {
        return homedir();
    }
    if (ruta.startsWith("~/") || (sep === "\\" && ruta.startsWith("~\\"))) {
        return join(homedir(), ruta.slice(2));
    }
    return resolve(proyecto, ruta.startsWith("file://") ? fileURLToPath(ruta) : ruta);
}

function existe(ruta: string) {
    return lstatSync(ruta, { throwIfNoEntry: false }) !== undefined;
}

// Sigue los enlaces simbólicos. De lo que aún no existe, resuelve la carpeta
// existente más cercana. Falla con un enlace roto: escribir en él crearía su
// destino, que puede estar en cualquier lugar.
function rutaReal(ruta: string): string {
    if (existe(ruta)) {
        return realpathSync(ruta);
    }
    return join(rutaReal(dirname(ruta)), basename(ruta));
}

// La carpeta del proyecto, sin enlaces.
export function raizReal(proyecto: string) {
    return realpathSync(proyecto);
}

function contiene(carpeta: string, ruta: string) {
    const relativa = relative(carpeta, ruta);
    return (
        relativa !== ".." &&
        !relativa.startsWith(`..${sep}`) &&
        !isAbsolute(relativa)
    );
}

export function ubicar(
    ruta: string,
    proyecto: string,
    { debeExistir = false } = {},
): Ubicacion {
    try {
        const absoluta = resolverComoPi(ruta, proyecto);
        if (debeExistir && !existe(absoluta)) {
            return { tipo: "incierta" };
        }
        const destino = rutaReal(absoluta);
        const tipo = contiene(raizReal(proyecto), destino) ? "dentro" : "fuera";
        return { tipo, destino };
    } catch {
        return { tipo: "incierta" };
    }
}
