import { open, realpath, stat } from "node:fs/promises";
import { join, relative } from "node:path";

export type Ejecutar = (
    comando: string,
    args: string[],
    opciones: { cwd: string; timeout: number },
) => Promise<{ code: number; stdout: string }>;

export interface Cambio {
    ruta: string;
    // Sin números en archivos binarios o demasiado grandes para contarlos.
    agregadas?: number | undefined;
    borradas?: number | undefined;
}

const ESPERA = 3000;
// El árbol vacío de git, para comparar en un repositorio sin commits.
const ARBOL_VACIO = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";
const MAXIMO_A_CONTAR = 1024 * 1024;

async function git(ejecutar: Ejecutar, carpeta: string, args: string[]) {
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

// Salida de `git diff --numstat -z --no-renames`: «agregadas\tborradas\truta\0»,
// con «-» en vez de números para los binarios.
export function leerNumstat(salida: string): Cambio[] {
    return salida
        .split("\0")
        .filter((registro) => registro !== "")
        .map((registro) => {
            const [agregadas = "-", borradas = "-", ...ruta] = registro.split("\t");
            return agregadas === "-" || borradas === "-"
                ? { ruta: ruta.join("\t") }
                : {
                      ruta: ruta.join("\t"),
                      agregadas: Number(agregadas),
                      borradas: Number(borradas),
                  };
        });
}

export function contarLineas(contenido: Buffer) {
    if (contenido.length === 0) {
        return 0;
    }
    let lineas = 0;
    for (const byte of contenido) {
        if (byte === 0x0a) {
            lineas++;
        }
    }
    return contenido.at(-1) === 0x0a ? lineas : lineas + 1;
}

// Un archivo sin seguimiento cuenta entero como agregado, igual que en git.
async function contarNuevo(archivo: string): Promise<Cambio["agregadas"]> {
    const manejador = await open(archivo, "r");
    try {
        const { size } = await manejador.stat();
        if (size > MAXIMO_A_CONTAR) {
            return undefined;
        }
        const contenido = await manejador.readFile();
        return contenido.includes(0) ? undefined : contarLineas(contenido);
    } finally {
        await manejador.close();
    }
}

async function modificado(archivo: string) {
    try {
        const datos = await stat(archivo);
        return datos.isFile() ? datos.mtimeMs : undefined;
    } catch {
        // Borrado: no tiene fecha con la que compararlo.
        return undefined;
    }
}

// El archivo con cambios sin confirmar modificado más recientemente, con la
// ruta relativa a `carpeta`.
export async function ultimoCambio(
    ejecutar: Ejecutar,
    carpeta: string,
): Promise<Cambio | undefined> {
    const raiz = (
        await git(ejecutar, carpeta, ["rev-parse", "--show-toplevel"])
    )?.trim();
    if (!raiz) {
        return undefined;
    }

    // Desde la raíz, git da todas las rutas relativas a ella.
    const diff = (base: string) =>
        git(ejecutar, raiz, ["diff", base, "--numstat", "-z", "--no-renames"]);
    const [cambios, nuevos] = await Promise.all([
        diff("HEAD").then((salida) => salida ?? diff(ARBOL_VACIO)),
        git(ejecutar, raiz, ["ls-files", "--others", "--exclude-standard", "-z"]),
    ]);
    const candidatos: (Cambio & { nuevo?: boolean })[] = [
        ...leerNumstat(cambios ?? ""),
        ...(nuevos ?? "")
            .split("\0")
            .filter((ruta) => ruta !== "")
            .map((ruta) => ({ ruta, nuevo: true })),
    ];

    const fechas = await Promise.all(
        candidatos.map(({ ruta }) => modificado(join(raiz, ruta))),
    );
    let ultimo: number | undefined;
    fechas.forEach((fecha, i) => {
        if (fecha !== undefined && (ultimo === undefined || fecha > fechas[ultimo]!)) {
            ultimo = i;
        }
    });
    const elegido = ultimo === undefined ? undefined : candidatos[ultimo];
    if (!elegido) {
        return undefined;
    }

    const archivo = join(raiz, elegido.ruta);
    // git da la raíz sin enlaces simbólicos; la carpeta puede tenerlos.
    const desde = await realpath(carpeta).catch(() => carpeta);
    const cambio: Cambio = {
        ruta: relative(desde, archivo),
        agregadas: elegido.agregadas,
        borradas: elegido.borradas,
    };
    if (elegido.nuevo) {
        try {
            cambio.agregadas = await contarNuevo(archivo);
        } catch {
            cambio.agregadas = undefined;
        }
    }
    return cambio;
}
