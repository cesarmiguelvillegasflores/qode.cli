import { readFile, readdir } from "node:fs/promises";
import { basename, join } from "node:path";
import type { Proceso } from "../../comun/procesos.ts";
import { leerMarca } from "./marca.ts";
import type { Marca } from "./marca.ts";

// Linux cuenta el inicio de un proceso en centésimas desde que arrancó el sistema.
const MS_POR_TIC = 10;
const SHELLS = ["sh", "bash", "dash", "zsh", "fish"];

interface Estado {
    // «T» si está en pausa y «Z» si ya acabó.
    letra: string;
    padre: number;
    // En tics.
    inicio: number;
}

interface Datos extends Estado {
    pid: number;
    argumentos: string[];
}

/**
 * Los comandos de este proyecto que siguen en segundo plano, el más antiguo primero.
 * De los que lanzan otros, como npm, solo el de arriba. También los que dejó un qode
 * ya cerrado. `raiz` es `/proc`, que solo existe en Linux.
 */
export async function leerProcesos(proyecto: string, raiz = "/proc"): Promise<Proceso[]> {
    const pids = await leerPids(raiz);
    const leer = (pid: number, archivo: string) => leerDe(raiz, pid, archivo);

    const padres = new Map<number, number>();
    const mirar = async (pid: number) => {
        const estado = leerEstado((await leer(pid, "stat")) ?? "");
        if (estado) {
            padres.set(pid, estado.padre);
        }
        return estado;
    };
    // Si cuelga del qode que lo lanzó, su comando aún no ha acabado.
    const enPrimerPlano = async (pid: number, { qode }: Marca) => {
        const vistos = new Set<number>();
        for (let actual = pid; actual > 1 && !vistos.has(actual); ) {
            if (actual === qode) {
                return true;
            }
            vistos.add(actual);
            const padre = padres.get(actual) ?? (await mirar(actual))?.padre;
            if (padre === undefined) {
                // Acaba de terminar: se sabrá en la próxima lectura.
                return true;
            }
            actual = padre;
        }
        return false;
    };

    const leidos = await Promise.all(
        pids.map(async (pid): Promise<Datos | undefined> => {
            const marca = leerMarca((await leer(pid, "environ")) ?? "");
            if (marca?.proyecto !== proyecto) {
                return undefined;
            }
            const [estado, orden] = [await mirar(pid), await leer(pid, "cmdline")];
            if (!estado || !orden || (await enPrimerPlano(pid, marca))) {
                return undefined;
            }
            return { pid, ...estado, argumentos: orden.replace(/\0+$/, "").split("\0") };
        }),
    );
    const suyos = leidos.filter((datos) => datos !== undefined);
    const hijosDe = (pid: number) => suyos.filter(({ padre }) => padre === pid);
    const arranque = Date.now() - parseFloat(await readFile(join(raiz, "uptime"), "utf8")) * 1000;
    return suyos
        .filter(({ padre }) => !suyos.some(({ pid }) => pid === padre))
        .sort((a, b) => a.inicio - b.inicio || a.pid - b.pid)
        .map((datos) => ({
            pid: datos.pid,
            inicio: datos.inicio,
            comando: describir(datos, hijosDe, proyecto),
            desde: arranque + datos.inicio * MS_POR_TIC,
            pausado: datos.letra === "T",
        }));
}

/** El estado de todos los procesos del sistema, por su número. */
export async function leerEstados(raiz = "/proc") {
    const estados = new Map<number, Estado>();
    await Promise.all(
        (await leerPids(raiz)).map(async (pid) => {
            const estado = leerEstado((await leerDe(raiz, pid, "stat")) ?? "");
            if (estado) {
                estados.set(pid, estado);
            }
        }),
    );
    return estados;
}

async function leerPids(raiz: string) {
    return (await readdir(raiz)).filter((nombre) => /^\d+$/.test(nombre)).map(Number);
}

// undefined si es de otro usuario o acaba de terminar.
function leerDe(raiz: string, pid: number, archivo: string) {
    return readFile(join(raiz, String(pid), archivo), "utf8").catch(() => undefined);
}

// «pid (nombre) estado padre …». El nombre puede llevar espacios y paréntesis.
function leerEstado(stat: string): Estado | undefined {
    const campos = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
    const [padre, inicio] = [Number(campos[1]), Number(campos[19])];
    return padre >= 0 && inicio >= 0 ? { letra: campos[0]!, padre, inicio } : undefined;
}

// Con «cd web && npm run dev &» queda un shell esperando a npm: interesa npm.
function describir(datos: Datos, hijosDe: (pid: number) => Datos[], proyecto: string): string {
    const [programa = "", ...resto] = datos.argumentos;
    const nombre = basename(programa);
    const orden = resto[0] === "-c" && SHELLS.includes(nombre) ? resto[1] : undefined;
    if (orden !== undefined) {
        const [hijo, ...otros] = hijosDe(datos.pid);
        return hijo && otros.length === 0 ? describir(hijo, hijosDe, proyecto) : orden.trim();
    }
    // Un programa puede cambiar su línea por un título, como «npm run dev».
    const visible = programa.startsWith("/") ? [nombre, ...resto] : datos.argumentos;
    return visible.join(" ").replaceAll(`${proyecto}/`, "").trim();
}
