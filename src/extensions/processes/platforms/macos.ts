import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { leerMarca } from "../marker.ts";
import type { Marca } from "../marker.ts";
import { SHELLS } from "./shells.ts";
import { avisarConSenal } from "./types.ts";
import type { Estados, Sistema } from "./types.ts";

const COLUMNAS = "pid=,ppid=,pgid=,stat=,lstart=";
// Las variables de entorno de todos los procesos ocupan.
const TOPE = 64 * 1024 * 1024;

export type Ps = (argumentos: string[]) => Promise<string>;

const ps: Ps = async (argumentos) => {
    const { stdout } = await promisify(execFile)("/bin/ps", argumentos, {
        maxBuffer: TOPE,
        // La fecha, siempre igual; las letras, sin escapar.
        env: { ...process.env, LC_ALL: undefined, LC_TIME: "C", LC_CTYPE: "en_US.UTF-8" },
    });
    return stdout;
};

/**
 * macOS no tiene `/proc`: lo cuenta `ps`. No enseña las variables de los programas del
 * propio sistema, como `/bin/bash`, así que a esos se los reconoce por su grupo.
 */
export function crearMacos(ejecutar: Ps = ps): Sistema {
    return {
        estados: async () => leerTabla(await ejecutar(["-axww", "-o", COLUMNAS])).estados,
        async marcados() {
            const { estados, restos } = leerTabla(await ejecutar(["-axww", "-E", "-o", `${COLUMNAS},command=`]));
            const marcas = new Map<number, Marca>();
            for (const [pid, resto] of restos) {
                // Las variables van detrás de la orden, separadas por espacios.
                const marca = leerMarca(resto.replaceAll(" ", "\0"));
                if (marca) {
                    marcas.set(pid, marca);
                }
            }
            return { estados, marcas };
        },
        async ordenes(pids) {
            if (pids.length === 0) {
                return new Map();
            }
            // Si no queda ninguno, `ps` acaba con error.
            const tabla = await ejecutar(["-ww", "-o", "pid=,command=", "-p", pids.join(",")]).catch(() => "");
            return new Map(
                [...tabla.matchAll(/^ *(\d+) (.+)$/gm)].map(([, pid, orden]) => [Number(pid), separar(orden!)]),
            );
        },
        avisar: avisarConSenal,
    };
}

function leerTabla(tabla: string) {
    const estados: Estados = new Map();
    const restos = new Map<number, string>();
    // La fecha son cinco palabras: «Fri Dec 25 16:08:03 2026».
    for (const linea of tabla.matchAll(/^ *(\d+) +(\d+) +(\d+) +(\S+) +(\S+ +\S+ +\S+ +\S+ +\d{4}) *(.*)$/gm)) {
        const [, pid, padre, grupo, letras, fecha, resto] = linea as unknown as string[];
        const inicio = Date.parse(fecha!);
        estados.set(Number(pid), {
            padre: Number(padre),
            grupo: Number(grupo),
            inicio,
            desde: inicio,
            pausado: letras!.startsWith("T"),
            acabado: letras!.startsWith("Z"),
        });
        restos.set(Number(pid), resto!);
    }
    return { estados, restos };
}

// `ps` junta los argumentos: solo importa separar la orden de un shell.
function separar(orden: string) {
    const [, programa, resto] = /^(\S+) -c (.*)$/.exec(orden) ?? [];
    return programa && SHELLS.test(programa) ? [programa, "-c", resto!] : orden.trimEnd().split(" ");
}
