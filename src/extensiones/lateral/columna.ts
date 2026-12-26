import type { Theme } from "@earendil-works/pi-coding-agent";
import { TECLA_PANEL_CAMBIOS, TECLA_PROCESOS, nombreDeTecla } from "../../comun/atajos.ts";
import type { Proceso } from "../../comun/procesos.ts";
import type { Tarea } from "../../comun/tareas.ts";
import type { Zona } from "../../comun/zonas.ts";
import { listaDeCambios } from "./cambios.ts";
import type { ArchivoVisto } from "./cambios.ts";
import { ANCHO, encuadrar } from "./caja.ts";
import type { Linea } from "./caja.ts";
import { DETALLES, dibujarEstado } from "./estado.ts";
import type { Estado, ZonaDeEstado } from "./estado.ts";
import { dibujarLista, filasDe, vigente } from "./lista.ts";
import { PANELES } from "./paneles.ts";
import type { Panel } from "./paneles.ts";
import { dibujarProcesos } from "./procesos.ts";
import { repartir } from "./reparto.ts";
import type { Peticion } from "./reparto.ts";
import { textos } from "./textos.ts";
import { cuentaDeTodos, dibujarTodos } from "./todos.ts";

// Con menos columnas, la conversación las necesita; con menos filas, no caben.
export const COLUMNAS_MINIMAS = 114;
export const FILAS_MINIMAS = 21;
// Los dos bordes de un panel.
const BORDES = 2;
// Las líneas de una lista con las que ya se puede usar (con ellas caben todos los
// paneles en FILAS_MINIMAS), y las que se quieren ver antes de que otro panel ocupe
// más.
const LINEAS_MINIMAS: Record<Exclude<Panel, "estado">, number> = { cambios: 2, procesos: 1, todos: 2 };
const LINEAS_COMODAS = 6;

export function hayHueco(columnas: number, filas: number) {
    return columnas >= COLUMNAS_MINIMAS && filas >= FILAS_MINIMAS;
}

/**
 * Lo que queda para la conversación y el chat junto a la columna. Con un ancho que
 * ya la tiene descontada no resta otra vez: al medirse, unas partes dibujan otras.
 */
export function anchoAlLado(ancho: number, columnas: number) {
    // Una columna libre a cada lado: la de la derecha es de la barra de
    // desplazamiento.
    return Math.min(ancho, columnas - ANCHO - 2);
}

export interface Contenido {
    estado: Estado;
    tareas: readonly Tarea[];
    procesos: readonly Proceso[];
    // undefined mientras se leen.
    archivos: readonly ArchivoVisto[] | undefined;
    // Con el teclado en la lista de cambios, el archivo en el que está.
    foco?: { opcion: string | undefined } | undefined;
}

// Las filas de cada panel, con sus bordes.
function disponer(contenido: Contenido, alto: number, theme: Theme): ReadonlyMap<Panel, number> {
    const { archivos, procesos, tareas } = contenido;
    const filasDeLista = {
        cambios: filasDe(listaDeCambios(archivos, theme)),
        procesos: procesos.length,
        todos: dibujarTodos(tareas, Infinity, theme).length,
    };
    const visibles = PANELES.filter((panel) => panel === "estado" || filasDeLista[panel] > 0);
    const peticiones = visibles.map((panel): Peticion => {
        if (panel === "estado") {
            const alturas = DETALLES.map(
                (detalle) => dibujarEstado(contenido.estado, detalle, theme).lineas.length + BORDES,
            );
            alturas.sort((a, b) => a - b);
            return { panel, alturas, comodo: alturas[0]! };
        }
        const lineas = filasDeLista[panel];
        const minimo = Math.min(lineas, LINEAS_MINIMAS[panel]);
        return {
            panel,
            alturas: Array.from({ length: lineas - minimo + 1 }, (_, i) => minimo + i + BORDES),
            comodo: Math.min(lineas, LINEAS_COMODAS) + BORDES,
        };
    });
    return repartir(peticiones, alto);
}

// Lo que se puede pulsar: la rama o la sesión del panel STATS, un proceso o un archivo de los cambios.
export type Accion = { tipo: "lazygit" } | { tipo: "sesiones" } | { tipo: "procesos"; pid?: number } | { tipo: "cambio"; opcion: string };

export interface Boton {
    accion: Accion;
    fila: number;
    col: number;
    ancho: number;
    alto: number;
}

export interface Columna {
    // Todas de ANCHO.
    lineas: string[];
    // Con la fila y la columna contadas desde la esquina de la columna, como
    // los botones.
    zonas: Zona[];
    botones: Boton[];
}

// Lo que abre cada fila de STATS que se puede pulsar.
const ABRE: Record<string, Accion> = { rama: { tipo: "lazygit" }, sesion: { tipo: "sesiones" } };

// La que lleva a cada panel.
const TECLAS: Partial<Record<Panel, string>> = { cambios: TECLA_PANEL_CAMBIOS, procesos: TECLA_PROCESOS };

// La zona de cada panel, para que null lo señale.
const ZONAS: Record<Panel, string> = {
    estado: "estado",
    cambios: "cambios",
    procesos: "procesos",
    todos: "tareas",
};

/** Los paneles, uno sobre otro desde arriba, en `alto` filas como mucho. */
export function dibujarColumna(
    contenido: Contenido,
    alto: number,
    theme: Theme,
    borde: (texto: string) => string,
): Columna {
    const columna: Columna = { lineas: [], zonas: [], botones: [] };
    const t = textos();
    for (const [panel, filas] of disponer(contenido, alto, theme)) {
        const { lineas, cuenta, zonas = [], botones = [] } = dibujarContenido(panel, contenido, filas - BORDES, theme);
        const titulo = theme.fg("accent", theme.bold(t.paneles[panel]));
        const tecla = TECLAS[panel];
        // El único que toma el teclado. Mientras lo tiene, su borde lo dice.
        const esCambios = panel === "cambios";
        const datos = [cuenta, tecla && nombreDeTecla(tecla)].filter((dato) => dato !== undefined);
        const esquina = datos.length > 0 ? theme.fg("muted", datos.join(" · ")) : undefined;
        const suyo = esCambios && contenido.foco ? (texto: string) => theme.fg("accent", texto) : borde;
        const fila = columna.lineas.length;
        columna.lineas.push(...encuadrar(theme, suyo, titulo, esquina, lineas));
        const sitio = { col: 0, ancho: ANCHO };
        columna.zonas.push(
            { id: ZONAS[panel], fila, ...sitio, alto: lineas.length + BORDES, borde: "dentro" },
            ...zonas.map((zona): Zona => ({ ...zona, fila: fila + 1 + zona.fila, ...sitio })),
        );
        columna.botones.push(...botones.map((boton): Boton => ({ ...boton, fila: fila + 1 + boton.fila, ...sitio })));
    }
    return columna;
}

interface Dibujo {
    lineas: Linea[];
    // Cuánto hay, para la esquina del panel. Sin pintar.
    cuenta?: string;
    // Con la fila contada desde la primera línea.
    botones?: Pick<Boton, "accion" | "fila" | "alto">[];
    zonas?: ZonaDeEstado[];
}

function dibujarContenido(panel: Panel, contenido: Contenido, alto: number, theme: Theme): Dibujo {
    const { estado, tareas, procesos, archivos, foco } = contenido;
    switch (panel) {
        case "estado": {
            const opciones = DETALLES.map((detalle) => dibujarEstado(estado, detalle, theme));
            const dibujo = opciones.find(({ lineas }) => lineas.length <= alto) ?? opciones.at(-1)!;
            return {
                ...dibujo,
                botones: dibujo.zonas.flatMap(({ id, fila, alto }) => {
                    const accion = ABRE[id];
                    return accion ? [{ accion, fila, alto }] : [];
                }),
            };
        }
        case "procesos": {
            const lineas = dibujarProcesos(procesos, alto, theme);
            return {
                lineas,
                cuenta: textos().enMarcha(procesos.filter(({ pausado }) => !pausado).length),
                // La última fila puede decir cuántos faltan: abre el panel sin elegir ninguno.
                botones: lineas.map((_, fila) => {
                    const pid = lineas.length < procesos.length && fila === alto - 1 ? undefined : procesos[fila]?.pid;
                    return { accion: { tipo: "procesos", ...(pid !== undefined && { pid }) }, fila, alto: 1 };
                }),
            };
        }
        case "todos":
            return { lineas: dibujarTodos(tareas, alto, theme), cuenta: cuentaDeTodos(tareas) };
        case "cambios": {
            const lista = listaDeCambios(archivos, theme);
            const { lineas, ids } = dibujarLista(lista, alto, foco && vigente(lista, foco.opcion), theme);
            return {
                lineas,
                ...(archivos?.length && { cuenta: textos().archivos(archivos.length) }),
                botones: ids.map((opcion, fila) => ({ accion: { tipo: "cambio", opcion }, fila, alto: 1 })),
            };
        }
    }
}
