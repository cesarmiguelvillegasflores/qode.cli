import { homedir } from "node:os";
import { dirname, join, relative, isAbsolute } from "node:path";
import { git } from "../../shared/git.ts";
import type { Ejecutar } from "../../shared/git.ts";
import { existe, rutaReal } from "../../shared/paths.ts";

/**
 * Si tiene sentido ofrecer un repositorio nuevo en esa carpeta. No, si ya hay uno que git
 * no pudo leer, ni en la carpeta personal o por encima, que juntaría todo lo del usuario.
 */
export function sePuedeCrear(carpeta: string, personal = homedir()) {
    const real = rutaReal(carpeta);
    const dentro = relative(real, rutaReal(personal));
    if (dentro === "" || (!dentro.startsWith("..") && !isAbsolute(dentro))) {
        return false;
    }
    for (let actual = real; ; actual = dirname(actual)) {
        if (existe(join(actual, ".git"))) {
            return false;
        }
        if (actual === dirname(actual)) {
            return true;
        }
    }
}

/** false si git falla o no está instalado. No confirma nada: solo crea `.git`. */
export async function crearRepositorio(ejecutar: Ejecutar, carpeta: string) {
    return (await git(ejecutar, carpeta, ["init", "--quiet"])) !== undefined;
}
