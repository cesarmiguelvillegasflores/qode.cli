import type { Theme } from "@earendil-works/pi-coding-agent";
import { nombreDeTecla } from "../../comun/atajos.ts";
import type { Trazo } from "../../comun/puntos.ts";
import type { Tarea } from "../../comun/tareas.ts";
import type { Zona } from "../../comun/zonas.ts";
import { ANCHO_BARRA, dibujarBarra } from "./barra.ts";
import { ANCHO, encuadrar } from "./caja.ts";
import { DETALLES, dibujarEstado } from "./estado.ts";
import type { Estado } from "./estado.ts";
import { PANELES, TECLAS } from "./paneles.ts";
import type { Contraidos, Panel } from "./paneles.ts";
import { textos } from "./textos.ts";
import { cuentaDeTodos, dibujarTodos } from "./todos.ts";

// Con menos columnas, la conversación las necesita; con menos filas, no caben.
export const COLUMNAS_MINIMAS = 110;
export const FILAS_MINIMAS = 20;
// Entre los paneles y la barra.
const SEPARACION = 1;
// Los dos bordes de un panel.
const BORDES = 2;
// Los todos que se quieren ver antes de resumir el estado.
const TODOS_COMODOS = 6;

export function hayHueco(columnas: number, filas: number) {
    return columnas >= COLUMNAS_MINIMAS && filas >= FILAS_MINIMAS;
}

/** Los paneles que hay, a un lado y otro: sin un plan aprobado no hay todos. */
export function repartirPaneles(hayTodos: boolean, contraidos: Contraidos) {
    const paneles = PANELES.filter((panel) => panel !== "todos" || hayTodos);
    return {
        desplegados: paneles.filter((panel) => !contraidos.has(panel)),
        enBarra: paneles.filter((panel) => contraidos.has(panel)),
    };
}

export function anchoDeColumna(hayTodos: boolean, contraidos: Contraidos) {
    const { desplegados, enBarra } = repartirPaneles(hayTodos, contraidos);
    const anchos = [...(desplegados.length > 0 ? [ANCHO] : []), ...(enBarra.length > 0 ? [ANCHO_BARRA] : [])];
    return anchos.reduce((total, ancho) => total + SEPARACION + ancho);
}

/**
 * Lo que queda para la conversación y el chat junto a una columna de ese ancho.
 * Con un ancho que ya lo tiene descontado no resta otra vez: al medirse, unas
 * partes dibujan otras.
 */
export function anchoAlLado(ancho: number, columnas: number, columna: number) {
    // Una columna libre a cada lado: la de la derecha es de la barra de
    // desplazamiento.
    return Math.min(ancho, columnas - columna - 2);
}

export interface Contenido {
    estado: Estado;
    tareas: readonly Tarea[];
    contraidos: Contraidos;
}

// Lo que se puede pulsar para contraer un panel o desplegarlo.
export interface Boton {
    panel: Panel;
    fila: number;
    col: number;
    ancho: number;
    alto: number;
}

export interface Columna {
    // Todas de `anchoDeColumna()`.
    lineas: string[];
    // Con la fila y la columna contadas desde la esquina de la columna, como
    // los botones.
    zonas: Zona[];
    botones: Boton[];
}

/**
 * Los paneles desplegados, uno sobre otro, y a su derecha la barra con los
 * contraídos, en `alto` filas como mucho.
 */
export function dibujarColumna(
    contenido: Contenido,
    alto: number,
    trazo: Trazo,
    theme: Theme,
    borde: (texto: string) => string,
): Columna {
    const { desplegados, enBarra } = repartirPaneles(contenido.tareas.length > 0, contenido.contraidos);
    const paneles = dibujarDesplegados(contenido, desplegados, alto, theme, borde);
    if (enBarra.length === 0) {
        return paneles;
    }
    const barra = dibujarBarra(enBarra, alto, trazo, theme, borde);
    const col = desplegados.length > 0 ? ANCHO + SEPARACION : 0;
    const zona = { fila: 0, col, ancho: ANCHO_BARRA, alto: barra.lineas.length };
    return {
        lineas: Array.from(
            { length: Math.min(alto, Math.max(paneles.lineas.length, barra.lineas.length)) },
            (_, i) =>
                (paneles.lineas[i] === undefined
                    ? " ".repeat(col)
                    : paneles.lineas[i] + " ".repeat(SEPARACION)) +
                (barra.lineas[i] ?? " ".repeat(ANCHO_BARRA)),
        ),
        zonas: [...paneles.zonas, { id: "contraidos", ...zona, borde: "dentro" }],
        botones: [
            ...paneles.botones,
            ...barra.botones.map((boton): Boton => ({ ...boton, col, ancho: ANCHO_BARRA })),
        ],
    };
}

function dibujarDesplegados(
    { estado, tareas }: Contenido,
    desplegados: readonly Panel[],
    alto: number,
    theme: Theme,
    borde: (texto: string) => string,
): Columna {
    const columna: Columna = { lineas: [], zonas: [], botones: [] };
    const conTodos = desplegados.includes("todos");
    // La flecha dice hacia dónde se contrae.
    const titulo = (texto: string) => theme.fg("accent", theme.bold(`${texto} ▸`));
    const atajo = (panel: Panel) => theme.fg("muted", nombreDeTecla(TECLAS[panel]));
    const poner = (panel: Panel, id: string, lineas: string[]) => {
        if (columna.lineas.length > 0) {
            columna.lineas.push(" ".repeat(ANCHO));
        }
        const fila = columna.lineas.length;
        columna.lineas.push(...lineas);
        columna.zonas.push({ id, fila, col: 0, ancho: ANCHO, alto: lineas.length, borde: "dentro" });
        columna.botones.push({ panel, fila, col: 0, ancho: ANCHO, alto: 1 });
    };

    if (desplegados.includes("estado")) {
        // Todas las líneas que ocuparían los todos, sin límite de alto.
        const enteros = conTodos ? dibujarTodos(tareas, Infinity, theme).length : 0;
        const paraTodos = conTodos ? 1 + BORDES + Math.min(enteros, TODOS_COMODOS) : 0;
        const opciones = DETALLES.map((detalle) => dibujarEstado(estado, detalle, theme));
        const cabe = (minimo: number) =>
            opciones.find(({ lineas }) => lineas.length + BORDES + minimo <= alto);
        const elegido = cabe(paraTodos) ?? cabe(0);
        if (!elegido) {
            // Ni resumido: con las filas de `hayHueco` siempre cabe.
            return columna;
        }
        poner("estado", "estado", encuadrar(theme, borde, titulo(textos().estado), atajo("estado"), elegido.lineas));
        // Con el marco por fuera de los bordes del panel.
        columna.zonas.push(
            ...elegido.zonas.map((zona): Zona => ({ ...zona, fila: zona.fila + 1, col: 0, ancho: ANCHO })),
        );
    }

    const separacion = columna.lineas.length > 0 ? 1 : 0;
    const resto = alto - columna.lineas.length - separacion - BORDES;
    if (conTodos && resto >= 1) {
        const cabecera = titulo(textos().todos) + cuentaDeTodos(tareas, theme);
        poner("todos", "tareas", encuadrar(theme, borde, cabecera, atajo("todos"), dibujarTodos(tareas, resto, theme)));
    }
    return columna;
}
