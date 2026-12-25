// Lecturas de git que comparten varias extensiones.

export type Ejecutar = (
    comando: string,
    args: string[],
    opciones: { cwd: string; timeout: number },
) => Promise<{ code: number; stdout: string }>;

const ESPERA = 3000;

// La salida de git, o undefined si falla o no hay git.
export async function git(ejecutar: Ejecutar, carpeta: string, args: string[], espera = ESPERA) {
    try {
        const { code, stdout } = await ejecutar("git", args, {
            cwd: carpeta,
            timeout: espera,
        });
        return code === 0 ? stdout : undefined;
    } catch {
        return undefined;
    }
}

export async function leerRama(ejecutar: Ejecutar, carpeta: string) {
    const salida = await git(ejecutar, carpeta, ["branch", "--show-current"]);
    // Vacía con HEAD separado.
    return salida?.trim() || undefined;
}
