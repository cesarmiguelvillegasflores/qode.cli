import { homedir } from "node:os";
import { dirname, join, relative, isAbsolute } from "node:path";
import { git } from "../../shared/git.ts";
import type { Run } from "../../shared/git.ts";
import { exists, realPath } from "../../shared/paths.ts";

/**
 * Si tiene sentido ofrecer un repositorio nuevo en esa carpeta. No, si ya hay uno que git
 * no pudo leer, ni en la carpeta personal o por encima, que juntaría todo lo del usuario.
 */
export function canBeCreated(folder: string, personal = homedir()) {
    const real = realPath(folder);
    const inside = relative(real, realPath(personal));
    if (inside === "" || (!inside.startsWith("..") && !isAbsolute(inside))) {
        return false;
    }
    for (let current = real; ; current = dirname(current)) {
        if (exists(join(current, ".git"))) {
            return false;
        }
        if (current === dirname(current)) {
            return true;
        }
    }
}

/** false si git falla o no está instalado. No confirma nada: solo crea `.git`. */
export async function createRepository(execute: Run, folder: string) {
    return (await git(execute, folder, ["init", "--quiet"])) !== undefined;
}
