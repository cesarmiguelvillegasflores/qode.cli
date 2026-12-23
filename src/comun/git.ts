// Lecturas de git que comparten la barra superior y la pantalla de inicio.

export type Ejecutar = (
    comando: string,
    args: string[],
    opciones: { cwd: string; timeout: number },
) => Promise<{ code: number; stdout: string }>;

const ESPERA = 3000;

// La salida de git, o undefined si falla o no hay git.
export async function git(ejecutar: Ejecutar, carpeta: string, args: string[]) {
    try {
        const { code, stdout } = await ejecutar("git", args, {
            cwd: carpeta,
            timeout: ESPERA,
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
