import type { Theme } from "@earendil-works/pi-coding-agent";
import { TECLA_PANEL_CAMBIOS, nombreDeTecla } from "../../comun/atajos.ts";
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
import { SEPARACION_FILAS, repartir } from "./reparto.ts";
import type { Peticion } from "./reparto.ts";
import { textos } from "./textos.ts";
import { cuentaDeTodos, dibujarTodos } from "./todos.ts";

// Con menos columnas, la conversación las necesita; con menos filas, no caben.
export const COLUMNAS_MINIMAS = 110;
export const FILAS_MINIMAS = 20;
// Los dos bordes de un panel.
const BORDES = 2;
// Las líneas de una lista con las que ya se puede usar (con ellas caben los tres
// paneles en FILAS_MINIMAS), y las que se quieren ver antes de que otro panel ocupe
// más.
const LINEAS_MINIMAS = 2;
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
    // undefined mientras se leen.
    archivos: readonly ArchivoVisto[] | undefined;
    // Con el teclado en la lista de cambios, el archivo en el que está.
    foco?: { opcion: string | undefined } | undefined;
}

// Las filas de cada panel, con sus bordes.
function disponer(contenido: Contenido, alto: number, theme: Theme): ReadonlyMap<Panel, number> {
    const peticiones = PANELES.map((panel): Peticion => {
        if (panel === "estado") {
            const alturas = DETALLES.map(
                (detalle) => dibujarEstado(contenido.estado, detalle, theme).lineas.length + BORDES,
            );
            alturas.sort((a, b) => a - b);
            return { panel, alturas, comodo: alturas[0]! };
        }
        const lineas =
            panel === "cambios"
                ? filasDe(listaDeCambios(contenido.archivos, theme))
                : dibujarTodos(contenido.tareas, Infinity, theme).length;
        const minimo = Math.min(lineas, LINEAS_MINIMAS);
        return {
            panel,
            alturas: Array.from({ length: lineas - minimo + 1 }, (_, i) => minimo + i + BORDES),
            comodo: Math.min(lineas, LINEAS_COMODAS) + BORDES,
        };
    });
    return repartir(peticiones, alto);
}

// Lo que se puede pulsar: la sesión del panel STATS o un archivo de los cambios.
export type Accion = { tipo: "sesiones" } | { tipo: "cambio"; opcion: string };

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

// La zona de cada panel, para que null lo señale.
const ZONAS: Record<Panel, string> = {
    estado: "estado",
    todos: "tareas",
    cambios: "cambios",
};

/**
 * Los paneles, uno sobre otro, en `alto` filas como mucho y centrados en la
 * pantalla; `arriba` son las filas de la pantalla que hay sobre la columna.
 */
export function dibujarColumna(
    contenido: Contenido,
    alto: number,
    theme: Theme,
    borde: (texto: string) => string,
    arriba = 0,
): Columna {
    return centrar(dibujarPaneles(contenido, disponer(contenido, alto, theme), theme, borde), alto, arriba);
}

function centrar({ lineas, zonas, botones }: Columna, alto: number, arriba: number): Columna {
    // Si son tan altos que el centro los metería en las filas de encima, empiezan
    // donde la columna.
    const encima = Math.max(0, Math.floor((arriba + alto - lineas.length) / 2) - arriba);
    const bajar = <T extends { fila: number }>(sitio: T): T => ({ ...sitio, fila: sitio.fila + encima });
    return {
        lineas: [...Array<string>(encima).fill(" ".repeat(ANCHO)), ...lineas],
        zonas: zonas.map(bajar),
        botones: botones.map(bajar),
    };
}

function dibujarPaneles(
    contenido: Contenido,
    altos: ReadonlyMap<Panel, number>,
    theme: Theme,
    borde: (texto: string) => string,
): Columna {
    const columna: Columna = { lineas: [], zonas: [], botones: [] };
    const t = textos();
    for (const [panel, filas] of altos) {
        if (columna.lineas.length > 0) {
            columna.lineas.push(...Array<string>(SEPARACION_FILAS).fill(" ".repeat(ANCHO)));
        }
        const { lineas, cuenta, zonas = [], botones = [] } = dibujarContenido(panel, contenido, filas - BORDES, theme);
        const titulo = theme.fg("accent", theme.bold(t.paneles[panel])) + (cuenta ?? "");
        // El único que toma el teclado. Mientras lo tiene, su borde lo dice.
        const esCambios = panel === "cambios";
        const atajo = esCambios ? theme.fg("muted", nombreDeTecla(TECLA_PANEL_CAMBIOS)) : undefined;
        const suyo = esCambios && contenido.foco ? (texto: string) => theme.fg("accent", texto) : borde;
        const fila = columna.lineas.length;
        columna.lineas.push(...encuadrar(theme, suyo, titulo, atajo, lineas));
        const sitio = { col: 0, ancho: ANCHO };
        columna.zonas.push(
            { id: ZONAS[panel], fila, ...sitio, alto: lineas.length + BORDES, borde: "dentro" },
            // Con el marco por fuera de los bordes del panel.
            ...zonas.map((zona): Zona => ({ ...zona, fila: fila + 1 + zona.fila, ...sitio })),
        );
        columna.botones.push(...botones.map((boton): Boton => ({ ...boton, fila: fila + 1 + boton.fila, ...sitio })));
    }
    return columna;
}

interface Dibujo {
    lineas: Linea[];
    // Lo que sigue al título.
    cuenta?: string;
    // Con la fila contada desde la primera línea.
    botones?: Pick<Boton, "accion" | "fila" | "alto">[];
    zonas?: ZonaDeEstado[];
}

function dibujarContenido(panel: Panel, contenido: Contenido, alto: number, theme: Theme): Dibujo {
    const { estado, tareas, archivos, foco } = contenido;
    switch (panel) {
        case "estado": {
            const opciones = DETALLES.map((detalle) => dibujarEstado(estado, detalle, theme));
            const dibujo = opciones.find(({ lineas }) => lineas.length <= alto) ?? opciones.at(-1)!;
            const sesion = dibujo.zonas.filter(({ id }) => id === "sesion");
            return {
                ...dibujo,
                botones: sesion.map(({ fila, alto }) => ({ accion: { tipo: "sesiones" }, fila, alto })),
            };
        }
        case "todos":
            return { lineas: dibujarTodos(tareas, alto, theme), cuenta: cuentaDeTodos(tareas, theme) };
        case "cambios": {
            const lista = listaDeCambios(archivos, theme);
            const { lineas, ids } = dibujarLista(lista, alto, foco && vigente(lista, foco.opcion), theme);
            return {
                lineas,
                ...(archivos?.length && { cuenta: theme.fg("muted", ` · ${archivos.length}`) }),
                botones: ids.map((opcion, fila) => ({ accion: { tipo: "cambio", opcion }, fila, alto: 1 })),
            };
        }
    }
}
