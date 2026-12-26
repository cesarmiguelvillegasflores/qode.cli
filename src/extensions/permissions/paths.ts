import { realpathSync } from "node:fs";
import { isAbsolute, relative, sep } from "node:path";
import { existe, resolverComoPi, rutaReal } from "../../shared/paths.ts";

export type Ubicacion =
    | { tipo: "dentro" | "fuera"; destino: string }
    // No se pudo comprobar: debe tratarse con la misma cautela que "fuera".
    | { tipo: "incierta" };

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
