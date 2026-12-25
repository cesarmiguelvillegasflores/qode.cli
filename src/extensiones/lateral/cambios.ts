import { lstatSync } from "node:fs";
import { join, relative } from "node:path";
import type { SessionEntry, Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { TECLA_CAMBIOS, nombreDeTecla } from "../../comun/atajos.ts";
import { sumar } from "../../comun/cambios.ts";
import type { Archivo, Cambios } from "../../comun/cambios.ts";
import { abreviarCarpeta } from "../../comun/carpeta.ts";
import { existe, resolverComoPi, rutaReal } from "../../comun/rutas.ts";
import { escaparLinea, recortar } from "../../comun/texto.ts";
import { INTERIOR } from "./caja.ts";
import { aLosLados } from "./lista.ts";
import type { Lista } from "./lista.ts";
import { textos } from "./textos.ts";

export interface ArchivoVisto {
    // Absoluta y sin enlaces.
    ruta: string;
    visible: string;
    // Lo editó el agente en esta sesión.
    deLaIa: boolean;
    // Lo que tiene sin confirmar en git.
    cambio?: Archivo;
}

// Los que enseña el panel; los demás se ven en la vista de cambios.
const ULTIMOS = 5;

// Lo que se puede elegir además de un archivo.
export const VER_CAMBIOS = "all";

const DE_EDITAR = new Set(["edit", "write"]);

/**
 * Los archivos que el agente editó en esta sesión, del último al primero. Lo que
 * cambia con `bash` no se puede saber.
 */
export function editadosPorIa(entradas: readonly SessionEntry[], proyecto: string): string[] {
    const pedidas = new Map<string, string>();
    const rutas = new Set<string>();
    for (const entrada of entradas) {
        if (entrada.type !== "message") {
            continue;
        }
        const { message } = entrada;
        if (message.role === "assistant") {
            for (const parte of message.content) {
                if (parte.type === "toolCall" && DE_EDITAR.has(parte.name)) {
                    const ruta: unknown = parte.arguments.path;
                    if (typeof ruta === "string") {
                        pedidas.set(parte.id, ruta);
                    }
                }
            }
        } else if (message.role === "toolResult" && !message.isError) {
            const pedida = pedidas.get(message.toolCallId);
            const ruta = pedida === undefined ? undefined : resolver(pedida, proyecto);
            if (ruta !== undefined) {
                // Al final otra vez, si ya estaba.
                rutas.delete(ruta);
                rutas.add(ruta);
            }
        }
    }
    return [...rutas].reverse();
}

function resolver(ruta: string, proyecto: string) {
    try {
        return rutaReal(resolverComoPi(ruta, proyecto));
    } catch {
        // Un enlace roto o una dirección que no se entiende.
        return undefined;
    }
}

// Cuándo cambió. Uno borrado ya no lo dice, y va al final.
function momento(ruta: string) {
    return lstatSync(ruta, { throwIfNoEntry: false })?.mtimeMs ?? 0;
}

/** Los del agente, aunque ya estén confirmados, y lo demás sin confirmar: del último cambio al primero. */
export function reunir(deLaIa: readonly string[], cambios: Cambios | undefined, proyecto: string): ArchivoVisto[] {
    const raiz = cambios?.raiz;
    const sinConfirmar = new Map(
        cambios?.archivos.map((cambio) => [join(cambios.raiz, cambio.ruta), cambio] as const),
    );
    const real = resolver(proyecto, proyecto) ?? proyecto;
    const ver = (ruta: string, esDeLaIa: boolean): ArchivoVisto => {
        const cambio = sinConfirmar.get(ruta);
        const cerca = [real, raiz].some((carpeta) => carpeta !== undefined && !relative(carpeta, ruta).startsWith(".."));
        return {
            ruta,
            visible: cerca ? relative(real, ruta) : abreviarCarpeta(ruta),
            deLaIa: esDeLaIa,
            ...(cambio && { cambio }),
        };
    };
    const suyos = new Set(deLaIa);
    const vistos = [
        // Uno que creó y ya no está no se puede ver ni editar.
        ...deLaIa.filter((ruta) => sinConfirmar.has(ruta) || existe(ruta)).map((ruta) => ver(ruta, true)),
        ...[...sinConfirmar.keys()].filter((ruta) => !suyos.has(ruta)).map((ruta) => ver(ruta, false)),
    ];
    const momentos = new Map(vistos.map(({ ruta }) => [ruta, momento(ruta)]));
    return vistos.sort((a, b) => momentos.get(b.ruta)! - momentos.get(a.ruta)!);
}

export function listaDeCambios(archivos: readonly ArchivoVisto[] | undefined, theme: Theme): Lista {
    const t = textos();
    const sinConfirmar = (archivos ?? []).flatMap(({ cambio }) => cambio ?? []);
    return {
        medio: (archivos ?? []).slice(0, ULTIMOS).map(({ ruta, visible, deLaIa, cambio }) => {
            const lineas = cambio && !cambio.opaco ? pintarLineas(cambio, theme) : "";
            const nombre = recortar(escaparLinea(visible), INTERIOR - 2 - visibleWidth(lineas) - 2, "inicio");
            const marca = deLaIa ? theme.fg("accent", "✦") : " ";
            const pintado =
                cambio?.tipo === "borrado"
                    ? theme.fg("dim", theme.strikethrough(nombre))
                    : theme.fg(cambio ? "text" : "muted", nombre);
            return { id: ruta, linea: aLosLados(`${marca} ${pintado}`, lineas) };
        }),
        abajo: sinConfirmar.length > 0 ? [{ id: VER_CAMBIOS, linea: pintarTotal(sinConfirmar, theme) }] : [],
        vacia: theme.fg("dim", archivos ? t.sinCambios : t.leyendo),
    };
}

function pintarTotal(sinConfirmar: readonly Archivo[], theme: Theme) {
    const total = pintarLineas(sumar(sinConfirmar), theme);
    const texto = textos().verCambios(nombreDeTecla(TECLA_CAMBIOS));
    return aLosLados(theme.fg("dim", recortar(texto, INTERIOR - visibleWidth(total) - 1, "final")), total);
}

function pintarLineas({ mas, menos }: { mas: number; menos: number }, theme: Theme) {
    return [
        ...(mas > 0 ? [theme.fg("toolDiffAdded", `+${mas}`)] : []),
        ...(menos > 0 ? [theme.fg("toolDiffRemoved", `-${menos}`)] : []),
    ].join(" ");
}
