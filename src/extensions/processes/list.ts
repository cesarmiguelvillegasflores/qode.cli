import { basename, win32 } from "node:path";
import type { Proceso } from "../../shared/processes.ts";
import type { Marca } from "./marker.ts";
import { SHELLS } from "./platforms/shells.ts";
import type { Estado, Estados, Sistema } from "./platforms/types.ts";

interface Datos extends Estado {
    pid: number;
    argumentos: string[];
    trabajo?: number;
}

/**
 * Los comandos de este proyecto que siguen en segundo plano, el más antiguo primero.
 * De los que lanzan otros, como npm, solo el de arriba. También los que dejó un qode
 * ya cerrado.
 */
export async function leerProcesos(proyecto: string, sistema: Sistema): Promise<Proceso[]> {
    const { estados, marcas } = await sistema.marcados();
    const nuestros = [...extender(estados, marcas)].filter(
        ([pid, marca]) =>
            marca.proyecto === proyecto &&
            !estados.get(pid)!.acabado &&
            (marca.trabajo !== undefined || !enPrimerPlano(pid, marca, estados)),
    );
    const ordenes = await sistema.ordenes(nuestros.map(([pid]) => pid));
    const suyos = nuestros.flatMap(([pid, marca]): Datos[] => {
        const argumentos = ordenes.get(pid);
        // El número de un trabajo solo significa algo en el qode que lo lanzó.
        const trabajo = marca.qode === process.pid ? marca.trabajo : undefined;
        return argumentos ? [{ pid, ...estados.get(pid)!, argumentos, ...(trabajo && { trabajo }) }] : [];
    });
    const hijosDe = (pid: number) => suyos.filter(({ padre }) => padre === pid);
    return suyos
        .filter(({ padre }) => !suyos.some(({ pid }) => pid === padre))
        .sort((a, b) => a.inicio - b.inicio || a.pid - b.pid)
        .map((datos) => ({
            pid: datos.pid,
            inicio: datos.inicio,
            comando: describir(datos, hijosDe, proyecto),
            desde: datos.desde,
            pausado: datos.pausado,
            ...(datos.trabajo && { trabajo: datos.trabajo }),
        }));
}

// Es de un comando también lo que lanzó y lo de su grupo, aunque no se les vea la marca.
function extender(estados: Estados, marcas: ReadonlyMap<number, Marca>) {
    const todas = new Map([...marcas].filter(([pid]) => estados.has(pid)));
    const grupos = new Map<number, Marca>();
    const suyo = estados.get(process.pid)?.grupo;
    for (const [pid, marca] of todas) {
        const grupo = estados.get(pid)!.grupo;
        // Nunca el del propio qode: metería lo que no es de un comando.
        if (grupo !== undefined && grupo !== suyo) {
            grupos.set(grupo, marca);
        }
    }
    const hijos = new Map<number, number[]>();
    for (const [pid, { padre, grupo }] of estados) {
        hijos.set(padre, [...(hijos.get(padre) ?? []), pid]);
        const marca = grupo === undefined ? undefined : grupos.get(grupo);
        if (marca && !todas.has(pid)) {
            todas.set(pid, marca);
        }
    }
    // Crece mientras se recorre.
    for (const [pid, marca] of todas) {
        for (const hijo of hijos.get(pid) ?? []) {
            if (!todas.has(hijo)) {
                todas.set(hijo, marca);
            }
        }
    }
    return todas;
}

// Si cuelga del qode que lo lanzó, su comando aún no ha acabado.
function enPrimerPlano(pid: number, { qode }: Marca, estados: Estados) {
    const vistos = new Set<number>();
    for (let actual = pid; actual > 1 && !vistos.has(actual); ) {
        if (actual === qode) {
            return true;
        }
        vistos.add(actual);
        const estado = estados.get(actual);
        if (!estado) {
            // Acaba de terminar: se sabrá en la próxima lectura.
            return true;
        }
        actual = estado.padre;
    }
    return false;
}

// Con «cd web && npm run dev &» queda un shell esperando a npm: interesa npm.
function describir(datos: Datos, hijosDe: (pid: number) => Datos[], proyecto: string): string {
    const [programa = "", ...resto] = datos.argumentos;
    const orden = resto[0] === "-c" && SHELLS.test(programa) ? resto[1] : undefined;
    if (orden !== undefined) {
        const [hijo, ...otros] = hijosDe(datos.pid);
        return hijo && otros.length === 0 ? describir(hijo, hijosDe, proyecto) : orden.trim();
    }
    // Un programa puede cambiar su línea por un título, como «npm run dev».
    const visible = [nombrar(programa), ...resto];
    // En Windows no puede, y npm se ve como «node …\npm-cli.js run dev».
    const [, npm] = visible[0] === "node" ? (/[\\/](npm|npx)-cli\.js$/.exec(resto[0] ?? "") ?? []) : [];
    return (npm ? [npm, ...resto.slice(1)] : visible)
        .join(" ")
        .replaceAll(`${proyecto}/`, "")
        .replaceAll(`${proyecto}\\`, "")
        .trim();
}

function nombrar(programa: string) {
    if (/^[a-z]:[\\/]|\.exe$/i.test(programa)) {
        return win32.basename(programa).replace(/\.exe$/i, "");
    }
    return programa.startsWith("/") ? basename(programa) : programa;
}
