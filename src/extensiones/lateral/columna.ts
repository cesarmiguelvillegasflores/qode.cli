import type { Theme } from "@earendil-works/pi-coding-agent";
import type { Tarea } from "../../comun/tareas.ts";
import type { Zona } from "../../comun/zonas.ts";
import { ANCHO, encuadrar } from "./caja.ts";
import { DETALLES, dibujarEstado } from "./estado.ts";
import type { Estado } from "./estado.ts";
import { textos } from "./textos.ts";
import { dibujarTodos, tituloDeTodos } from "./todos.ts";

// Con menos columnas, la conversación las necesita; con menos filas, no caben.
const COLUMNAS_MINIMAS = 110;
const FILAS_MINIMAS = 20;
// Una columna libre a cada lado: la de la derecha es de la barra de
// desplazamiento.
export const RESERVA = ANCHO + 2;
// Los dos bordes de un panel.
const BORDES = 2;
// Los todos que se quieren ver antes de resumir el estado.
const TODOS_COMODOS = 6;

export function hayHueco(columnas: number, filas: number) {
    return columnas >= COLUMNAS_MINIMAS && filas >= FILAS_MINIMAS;
}

export interface Contenido {
    estado: Estado;
    tareas: readonly Tarea[];
    plegado: boolean;
}

export interface Columna {
    lineas: string[];
    // Con la fila y la columna contadas desde la esquina de la columna.
    zonas: Zona[];
    // La fila del título de los todos, que los pliega.
    filaTodos?: number;
}

/** Los dos paneles, uno sobre otro, en `alto` filas como mucho. */
export function dibujarColumna(
    { estado, tareas, plegado }: Contenido,
    alto: number,
    theme: Theme,
    borde: (texto: string) => string,
): Columna {
    const hayTodos = tareas.length > 0;
    // Todas las líneas que ocuparían, sin límite de alto.
    const enteros = hayTodos && !plegado ? dibujarTodos(tareas, Infinity, theme).length : 0;
    const paraTodos = hayTodos ? 1 + BORDES + Math.min(enteros, TODOS_COMODOS) : 0;
    const opciones = DETALLES.map((detalle) => dibujarEstado(estado, detalle, theme));
    const cabe = (minimo: number) =>
        opciones.find(({ lineas }) => lineas.length + BORDES + minimo <= alto);
    const elegido = cabe(paraTodos) ?? cabe(0);
    if (!elegido) {
        // Algo ocupa casi toda la pantalla, como una pregunta larga.
        return { lineas: [], zonas: [] };
    }

    const lineas = encuadrar(theme, borde, theme.fg("accent", theme.bold(textos().estado)), elegido.lineas);
    const zonas: Zona[] = [
        { id: "estado", fila: 0, col: 0, ancho: ANCHO, alto: lineas.length, borde: "dentro" },
        ...elegido.zonas.map((zona): Zona => {
            const fila = zona.fila + 1;
            // Un dato, con flechas a los lados; una sección, con el marco por
            // fuera de los bordes del panel.
            return zona.alto === 1 && zona.col > 0
                ? { ...zona, fila, col: zona.col + 2, borde: "flechas" }
                : { ...zona, fila, col: 0, ancho: ANCHO };
        }),
    ];

    const resto = alto - lineas.length - 1 - BORDES;
    if (!hayTodos || resto < (plegado ? 0 : 1)) {
        return { lineas, zonas };
    }
    const filaTodos = lineas.length + 1;
    const lista = encuadrar(
        theme,
        borde,
        tituloDeTodos(tareas, plegado, theme),
        plegado ? [] : dibujarTodos(tareas, resto, theme),
    );
    return {
        lineas: [...lineas, " ".repeat(ANCHO), ...lista],
        zonas: [
            ...zonas,
            { id: "tareas", fila: filaTodos, col: 0, ancho: ANCHO, alto: lista.length, borde: "dentro" },
        ],
        filaTodos,
    };
}
