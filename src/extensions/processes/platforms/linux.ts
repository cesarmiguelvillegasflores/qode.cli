import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { leerMarca } from "../marker.ts";
import type { Marca } from "../marker.ts";
import { avisarConSenal } from "./types.ts";
import type { Estado, Estados, Sistema } from "./types.ts";

// El inicio de un proceso va en centésimas desde que arrancó el sistema.
const MS_POR_TIC = 10;

/** Linux lo cuenta todo en archivos, en `/proc`. */
export function crearLinux(raiz = "/proc"): Sistema {
    // undefined si es de otro usuario o acaba de terminar.
    const leer = (pid: number, archivo: string) =>
        readFile(join(raiz, String(pid), archivo), "utf8").catch(() => undefined);

    async function estados(): Promise<Estados> {
        const arranque = Date.now() - parseFloat(await readFile(join(raiz, "uptime"), "utf8")) * 1000;
        const pids = (await readdir(raiz)).filter((nombre) => /^\d+$/.test(nombre)).map(Number);
        const leidos = await Promise.all(
            pids.map(async (pid) => [pid, leerEstado((await leer(pid, "stat")) ?? "", arranque)] as const),
        );
        return new Map(leidos.filter((par): par is [number, Estado] => par[1] !== undefined));
    }

    return {
        estados,
        async marcados() {
            const todos = await estados();
            const marcas = new Map<number, Marca>();
            await Promise.all(
                [...todos.keys()].map(async (pid) => {
                    const marca = leerMarca((await leer(pid, "environ")) ?? "");
                    if (marca) {
                        marcas.set(pid, marca);
                    }
                }),
            );
            return { estados: todos, marcas };
        },
        async ordenes(pids) {
            const ordenes = new Map<number, string[]>();
            for (const pid of pids) {
                const orden = await leer(pid, "cmdline");
                if (orden) {
                    ordenes.set(pid, orden.replace(/\0+$/, "").split("\0"));
                }
            }
            return ordenes;
        },
        avisar: avisarConSenal,
    };
}

// «pid (nombre) estado padre …». El nombre puede llevar espacios y paréntesis.
function leerEstado(stat: string, arranque: number): Estado | undefined {
    const campos = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
    const [padre, inicio] = [Number(campos[1]), Number(campos[19])];
    return padre >= 0 && inicio >= 0
        ? {
              padre,
              inicio,
              desde: arranque + inicio * MS_POR_TIC,
              pausado: campos[0] === "T",
              acabado: campos[0] === "Z",
          }
        : undefined;
}
