// Lecturas de git que comparten varias extensiones.

export type Run = (
    command: string,
    args: string[],
    options: { cwd: string; timeout: number },
) => Promise<{ code: number; stdout: string }>;

// Lo que se lee de git en la carpeta de la sesión, que manda como dato, ha cambiado: se
// creó un repositorio o se cerró lazygit o el editor del usuario.
export const REPOSITORY_EVENT = "qode:repository";

// Abrir lazygit (extensión `lazygit`).
export const LAZYGIT_EVENT = "qode:lazygit";

const WAITING = 3000;

// La salida de git, o undefined si falla o no hay git.
export async function git(execute: Run, folder: string, args: string[], waiting = WAITING) {
    try {
        const { code, stdout } = await execute("git", args, {
            cwd: folder,
            timeout: waiting,
        });
        return code === 0 ? stdout : undefined;
    } catch {
        return undefined;
    }
}

export async function readBranch(execute: Run, folder: string) {
    const output = await git(execute, folder, ["branch", "--show-current"]);
    // Vacía con HEAD separado.
    return output?.trim() || undefined;
}
