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
export const COLUMNAS_MINIMAS = 114;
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

interface Disposicion {
    // Las filas de cada panel, con sus bordes y sin contar el aire.
    altos: ReadonlyMap<Panel, number>;
    // Las libres encima y debajo del contenido de cada uno.
    aire: number;
}

function disponer(contenido: Contenido, alto: number, theme: Theme): Disposicion {
    const visibles = PANELES.filter((panel) => panel !== "todos" || contenido.tareas.length > 0);
    const peticiones = visibles.map((panel): Peticion => {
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
    // Con aire solo si no le quita sitio a nada: STATS entero y las listas cómodas.
    const comodas = peticiones.reduce(
        (total, { panel, alturas, comodo }) =>
            total + SEPARACION_FILAS + (panel === "estado" ? alturas.at(-1)! : comodo),
        -SEPARACION_FILAS,
    );
    const delAire = 2 * peticiones.length;
    const aire = comodas + delAire <= alto ? 1 : 0;
    return { altos: repartir(peticiones, alto - aire * delAire), aire };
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

/** Los paneles, uno sobre otro desde arriba, en `alto` filas como mucho. */
export function dibujarColumna(
    contenido: Contenido,
    alto: number,
    theme: Theme,
    borde: (texto: string) => string,
): Columna {
    const columna: Columna = { lineas: [], zonas: [], botones: [] };
    const t = textos();
    const { altos, aire } = disponer(contenido, alto, theme);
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
        columna.lineas.push(...encuadrar(theme, suyo, titulo, atajo, lineas, aire));
        const sitio = { col: 0, ancho: ANCHO };
        const primera = fila + 1 + aire;
        columna.zonas.push(
            { id: ZONAS[panel], fila, ...sitio, alto: lineas.length + BORDES + 2 * aire, borde: "dentro" },
            // Con el marco por fuera de los bordes del panel.
            ...zonas.map((zona): Zona => ({ ...zona, fila: primera + zona.fila, ...sitio })),
        );
        columna.botones.push(...botones.map((boton): Boton => ({ ...boton, fila: primera + boton.fila, ...sitio })));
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
