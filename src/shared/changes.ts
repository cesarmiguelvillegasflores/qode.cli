import { lstat, readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { git, leerRama } from "./git.ts";
import type { Ejecutar } from "./git.ts";

// Lo que hay sin confirmar en git: lo leen el panel de estado y la vista de
// cambios (/qode:changes).

export type TipoCambio = "modificado" | "nuevo" | "borrado" | "renombrado";

export interface Archivo {
    // Desde la raíz del repositorio.
    ruta: string;
    // La de antes, si se renombró.
    antes?: string;
    tipo: TipoCambio;
    mas: number;
    menos: number;
    // Sin líneas que contar ni mostrar: binario, demasiado grande o una carpeta.
    opaco?: boolean;
    // Git aún no lo conoce, así que no tiene diff.
    sinSeguir?: boolean;
}

export interface Cambios {
    raiz: string;
    // El commit con el que se compara, o el árbol vacío si aún no hay ninguno.
    base: string;
    archivos: Archivo[];
}

// Una copia de trabajo del repositorio (git worktree): la principal es otra más.
export interface Arbol {
    // El de su carpeta.
    nombre: string;
    // O el commit, si no está en ninguna.
    rama: string | undefined;
    cambios: Cambios;
}

// Más que las demás lecturas: en un repositorio grande, git mira cada archivo.
const ESPERA = 10_000;
// Los archivos nuevos se leen enteros para contar sus líneas.
const TAMANO_MAXIMO = 1024 * 1024;
const NUEVOS_CONTADOS = 200;
const A_LA_VEZ = 16;

// Sin bloquear el índice, que puede estar usando el agente, ni ejecutar los
// programas que el repositorio tenga configurados.
const PRUDENTE = ["--no-optional-locks", "--literal-pathspecs", "-c", "core.fsmonitor=false"];
const DIFF = [...PRUDENTE, "diff", "--no-ext-diff", "--no-textconv", "--no-color", "--ignore-submodules=dirty", "-M"];

// undefined si la carpeta no es de un repositorio o git no responde.
export async function leerCambios(ejecutar: Ejecutar, carpeta: string): Promise<Cambios | undefined> {
    const raiz = (await git(ejecutar, carpeta, ["rev-parse", "--show-toplevel"]))?.replace(/\r?\n$/, "");
    if (!raiz) {
        return undefined;
    }
    const base =
        (await git(ejecutar, raiz, ["rev-parse", "--verify", "--quiet", "HEAD"])) ??
        (await git(ejecutar, raiz, ["hash-object", "-t", "tree", "--stdin"]));
    if (!base) {
        return undefined;
    }
    const [seguidos, nuevos] = await Promise.all([
        git(ejecutar, raiz, [...DIFF, "--raw", "--numstat", "-z", base.trim(), "--"], ESPERA),
        git(ejecutar, raiz, [...PRUDENTE, "ls-files", "--others", "--exclude-standard", "-z"], ESPERA),
    ]);
    if (seguidos === undefined || nuevos === undefined) {
        return undefined;
    }
    const sinSeguir = await contarNuevos(raiz, nuevos.split("\0").filter(Boolean));
    const archivos = [...leerDiff(seguidos), ...sinSeguir].sort((a, b) => (a.ruta < b.ruta ? -1 : 1));
    return { raiz, base: base.trim(), archivos };
}

/** Los de todas las copias de trabajo del repositorio, primero la de esa carpeta. */
export async function leerArboles(ejecutar: Ejecutar, carpeta: string): Promise<Arbol[] | undefined> {
    const [actual, rama, salida] = await Promise.all([
        leerCambios(ejecutar, carpeta),
        leerRama(ejecutar, carpeta),
        git(ejecutar, carpeta, [...PRUDENTE, "worktree", "list", "--porcelain", "-z"]),
    ]);
    if (!actual) {
        return undefined;
    }
    const lista = leerWorktrees(salida ?? "");
    const suya = lista.find(({ ruta }) => ruta === actual.raiz)?.rama ?? rama;
    const otros = await Promise.all(
        lista
            .filter(({ ruta }) => ruta !== actual.raiz)
            .map(async ({ ruta, rama }): Promise<Arbol | undefined> => {
                const cambios = await leerCambios(ejecutar, ruta);
                return cambios && { nombre: basename(ruta), rama, cambios };
            }),
    );
    return [
        { nombre: basename(actual.raiz), rama: suya, cambios: actual },
        ...otros.filter((arbol) => arbol !== undefined),
    ];
}

// La salida de `git worktree list --porcelain -z`: los datos de cada uno, y uno vacío
// detrás. Sin los que no tienen archivos o cuya carpeta ya no está.
export function leerWorktrees(salida: string) {
    return salida.split("\0\0").flatMap((bloque) => {
        const datos = new Map(
            bloque.split("\0").map((linea) => {
                const espacio = linea.indexOf(" ");
                return espacio < 0 ? [linea, ""] : [linea.slice(0, espacio), linea.slice(espacio + 1)];
            }),
        );
        const ruta = datos.get("worktree");
        if (!ruta || datos.has("bare") || datos.has("prunable")) {
            return [];
        }
        return [{ ruta, rama: datos.get("branch")?.replace(/^refs\/heads\//, "") ?? datos.get("HEAD")?.slice(0, 7) }];
    });
}

export function sumar(archivos: readonly Archivo[]) {
    return archivos.reduce(
        (total, { mas, menos }) => ({ mas: total.mas + mas, menos: total.menos + menos }),
        { mas: 0, menos: 0 },
    );
}

const TIPOS: Record<string, TipoCambio> = { A: "nuevo", D: "borrado", R: "renombrado" };

// La salida de `git diff --raw --numstat -z`: primero qué le pasó a cada
// archivo y después sus líneas. Con -z las rutas van tal cual, sin comillas.
export function leerDiff(salida: string): Archivo[] {
    const trozos = salida.split("\0");
    const archivos = new Map<string, Archivo>();
    for (let i = 0; i < trozos.length; ) {
        const trozo = trozos[i++]!;
        if (trozo.startsWith(":")) {
            const letra = trozo.split(" ").at(-1)![0]!;
            const doble = letra === "R" || letra === "C";
            const antes = doble ? trozos[i++]! : undefined;
            const ruta = trozos[i++]!;
            archivos.set(ruta, {
                ruta,
                tipo: TIPOS[letra] ?? "modificado",
                mas: 0,
                menos: 0,
                ...(antes !== undefined && { antes }),
            });
            continue;
        }
        const lineas = /^(\d+|-)\t(\d+|-)\t(.*)$/s.exec(trozo);
        if (!lineas) {
            continue;
        }
        const [, mas, menos, escrita] = lineas;
        // En los renombrados, la ruta de antes y la nueva van aparte.
        const ruta = escrita || trozos[(i += 2) - 1]!;
        const archivo = archivos.get(ruta);
        if (archivo && mas === "-") {
            archivo.opaco = true;
        } else if (archivo) {
            archivo.mas = Number(mas);
            archivo.menos = Number(menos);
        }
    }
    return [...archivos.values()];
}

async function contarNuevos(raiz: string, rutas: string[]): Promise<Archivo[]> {
    const archivos: Archivo[] = rutas.map((ruta) => ({
        ruta,
        tipo: "nuevo",
        mas: 0,
        menos: 0,
        sinSeguir: true,
    }));
    const contar = async (archivo: Archivo) => {
        const texto = await leerTexto(join(raiz, archivo.ruta));
        if (texto === undefined) {
            archivo.opaco = true;
        } else {
            archivo.mas = lineasDe(texto).length;
        }
    };
    archivos.slice(NUEVOS_CONTADOS).forEach((archivo) => (archivo.opaco = true));
    for (let i = 0; i < Math.min(archivos.length, NUEVOS_CONTADOS); i += A_LA_VEZ) {
        await Promise.all(archivos.slice(i, Math.min(i + A_LA_VEZ, NUEVOS_CONTADOS)).map(contar));
    }
    return archivos;
}

// undefined si no es un archivo normal (leer una tubería no terminaría nunca),
// es muy grande o es binario, que git reconoce igual: por un byte nulo.
async function leerTexto(ruta: string): Promise<string | undefined> {
    try {
        const datos = await lstat(ruta);
        if (!datos.isFile() || datos.size > TAMANO_MAXIMO) {
            return undefined;
        }
        const contenido = await readFile(ruta);
        return contenido.subarray(0, 8000).includes(0) ? undefined : contenido.toString("utf8");
    } catch {
        // Se borró mientras tanto o no se puede leer.
        return undefined;
    }
}

function lineasDe(texto: string) {
    const lineas = texto.split("\n");
    if (lineas.at(-1) === "") {
        lineas.pop();
    }
    return lineas;
}

// Con más líneas, solo se enseñan los cambios y lo que los rodea.
const LINEAS_ENTERO = 20_000;

/** El archivo entero con sus cambios, como un diff, o solo sus trozos si es muy largo. */
export async function leerEntero(ejecutar: Ejecutar, cambios: Cambios, archivo: Archivo) {
    const entero = await leerDiffDe(ejecutar, cambios, archivo, LINEAS_ENTERO);
    return entero && entero.length > LINEAS_ENTERO ? leerDiffDe(ejecutar, cambios, archivo) : entero;
}

// El diff de un archivo, como lo escribe git y sin su cabecera, con `alrededor` líneas
// sin cambios junto a las que cambiaron. undefined si no se puede mostrar.
export async function leerDiffDe(
    ejecutar: Ejecutar,
    { raiz, base }: Cambios,
    { ruta, antes, opaco, sinSeguir }: Archivo,
    alrededor = 3,
): Promise<string[] | undefined> {
    if (opaco) {
        return undefined;
    }
    if (sinSeguir) {
        const texto = await leerTexto(join(raiz, ruta));
        if (texto === undefined) {
            return undefined;
        }
        const lineas = lineasDe(texto);
        return lineas.length === 0 ? [] : [`@@ -0,0 +1,${lineas.length} @@`, ...lineas.map((l) => `+${l}`)];
    }
    const rutas = antes === undefined ? [ruta] : [antes, ruta];
    const salida = await git(ejecutar, raiz, [...DIFF, `-U${alrededor}`, base, "--", ...rutas], ESPERA);
    if (salida === undefined) {
        return undefined;
    }
    const lineas = lineasDe(salida);
    const primera = lineas.findIndex((linea) => linea.startsWith("@@"));
    // Sin ningún trozo solo cambió el nombre o los permisos.
    return primera < 0 ? [] : lineas.slice(primera);
}
