import type { Theme } from "@earendil-works/pi-coding-agent";
import { nombreDeTecla } from "../../comun/atajos.ts";
import type { Trazo } from "../../comun/puntos.ts";
import type { Tarea } from "../../comun/tareas.ts";
import type { Zona } from "../../comun/zonas.ts";
import { listaDeCambios } from "./cambios.ts";
import type { ArchivoVisto } from "./cambios.ts";
import { ANCHO_BARRA, dibujarBarra } from "./barra.ts";
import { ANCHO, encuadrar } from "./caja.ts";
import type { Linea } from "./caja.ts";
import { DETALLES, dibujarEstado } from "./estado.ts";
import type { Estado, ZonaDeEstado } from "./estado.ts";
import { dibujarLista, filasDe, vigente } from "./lista.ts";
import type { Lista } from "./lista.ts";
import { PANELES, TECLAS } from "./paneles.ts";
import type { Contraidos, Panel } from "./paneles.ts";
import { SEPARACION_FILAS, repartir } from "./reparto.ts";
import type { Peticion } from "./reparto.ts";
import { listaDeSesiones } from "./sesiones.ts";
import type { Sesion } from "./sesiones.ts";
import { textos } from "./textos.ts";
import { cuentaDeTodos, dibujarTodos } from "./todos.ts";

// Con menos columnas, la conversación las necesita; con menos filas, no caben.
export const COLUMNAS_MINIMAS = 110;
export const FILAS_MINIMAS = 20;
// Entre los paneles y la barra.
const SEPARACION = 1;
// Los dos bordes de un panel.
const BORDES = 2;
// Las líneas de una lista con las que ya se puede usar, y las que se quieren ver
// antes de que otro panel ocupe más.
const LINEAS_MINIMAS = 3;
const LINEAS_COMODAS = 6;

export function hayHueco(columnas: number, filas: number) {
    return columnas >= COLUMNAS_MINIMAS && filas >= FILAS_MINIMAS;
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
    // undefined mientras se leen.
    archivos: readonly ArchivoVisto[] | undefined;
    sesiones: readonly Sesion[] | undefined;
    contraidos: Contraidos;
    // El último que se desplegó: si no caben todos, es el primero.
    preferido?: Panel | undefined;
    // El panel que tiene el teclado y la opción en la que está.
    foco?: { panel: Panel; opcion: string | undefined } | undefined;
    ahora: number;
}

/** La lista de un panel que tiene algo que elegir. */
export function listaDe(panel: Panel, contenido: Contenido, theme: Theme): Lista | undefined {
    switch (panel) {
        case "cambios":
            return listaDeCambios(contenido.archivos, theme);
        case "sesiones":
            return listaDeSesiones(contenido.sesiones, contenido.ahora, theme);
        default:
            return undefined;
    }
}

export interface Disposicion {
    // Las filas de cada panel a la vista, con sus bordes.
    altos: ReadonlyMap<Panel, number>;
    // Los contraídos y los que no caben.
    enBarra: readonly Panel[];
}

/** Qué paneles se ven desplegados, con cuánto alto, y cuáles van en la barra. */
export function disponer(contenido: Contenido, alto: number, theme: Theme): Disposicion {
    const peticiones = PANELES.filter((panel) => !contenido.contraidos.has(panel)).map((panel): Peticion => {
        if (panel === "estado") {
            const alturas = DETALLES.map(
                (detalle) => dibujarEstado(contenido.estado, detalle, theme).lineas.length + BORDES,
            );
            alturas.sort((a, b) => a - b);
            return { panel, alturas, comodo: alturas[0]! };
        }
        const lista = listaDe(panel, contenido, theme);
        const lineas = lista ? filasDe(lista) : dibujarTodos(contenido.tareas, Infinity, theme).length;
        const minimo = Math.min(lineas, LINEAS_MINIMAS);
        return {
            panel,
            alturas: Array.from({ length: lineas - minimo + 1 }, (_, i) => minimo + i + BORDES),
            comodo: Math.min(lineas, LINEAS_COMODAS) + BORDES,
        };
    });
    const altos = repartir(peticiones, alto, contenido.preferido);
    return { altos, enBarra: PANELES.filter((panel) => !altos.has(panel)) };
}

export function anchoDeColumna({ altos, enBarra }: Disposicion) {
    const anchos = [...(altos.size > 0 ? [ANCHO] : []), ...(enBarra.length > 0 ? [ANCHO_BARRA] : [])];
    return anchos.reduce((total, ancho) => total + SEPARACION + ancho);
}

// Lo que se puede pulsar: el título de un panel o su icono, que lo contraen o lo
// despliegan, o una opción de su lista.
export interface Boton {
    panel: Panel;
    opcion?: string;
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

// La zona de cada panel, para que null lo señale.
const ZONAS: Record<Panel, string> = {
    estado: "estado",
    todos: "tareas",
    cambios: "cambios",
    sesiones: "sesiones",
};

// Las filas libres encima de algo para que quede centrado en la pantalla: las
// `alto` de la columna y las `arriba` que tiene por encima. Si es tan alto que el
// centro lo metería en estas, empieza donde la columna.
const filasEncima = (filas: number, alto: number, arriba: number) =>
    Math.max(0, Math.floor((arriba + alto - filas) / 2) - arriba);

/**
 * Los paneles desplegados, uno sobre otro, y a su derecha la barra con los demás,
 * en `alto` filas como mucho. Los paneles y los iconos de la barra se centran en
 * la pantalla, cada grupo por su cuenta; `arriba` son las filas de la pantalla que
 * hay sobre la columna.
 */
export function dibujarColumna(
    contenido: Contenido,
    alto: number,
    trazo: Trazo,
    theme: Theme,
    borde: (texto: string) => string,
    arriba = 0,
): Columna {
    const disposicion = disponer(contenido, alto, theme);
    const paneles = centrar(dibujarPaneles(contenido, disposicion, theme, borde), alto, arriba);
    const { enBarra, altos } = disposicion;
    if (enBarra.length === 0) {
        return paneles;
    }
    const barra = dibujarBarra(enBarra, alto, trazo, theme);
    const encima = filasEncima(barra.lineas.length, alto, arriba);
    const col = altos.size > 0 ? ANCHO + SEPARACION : 0;
    const zona = { fila: encima, col, ancho: ANCHO_BARRA, alto: barra.lineas.length };
    return {
        lineas: Array.from(
            { length: Math.min(alto, Math.max(paneles.lineas.length, encima + barra.lineas.length)) },
            (_, i) =>
                (paneles.lineas[i] === undefined
                    ? " ".repeat(col)
                    : paneles.lineas[i] + " ".repeat(SEPARACION)) +
                (barra.lineas[i - encima] ?? " ".repeat(ANCHO_BARRA)),
        ),
        zonas: [...paneles.zonas, { id: "contraidos", ...zona }],
        botones: [
            ...paneles.botones,
            ...barra.botones.map((boton): Boton => ({ ...boton, fila: boton.fila + encima, col, ancho: ANCHO_BARRA })),
        ],
    };
}

function centrar({ lineas, zonas, botones }: Columna, alto: number, arriba: number): Columna {
    const encima = lineas.length > 0 ? filasEncima(lineas.length, alto, arriba) : 0;
    const bajar = <T extends { fila: number }>(sitio: T): T => ({ ...sitio, fila: sitio.fila + encima });
    return {
        lineas: [...Array<string>(encima).fill(" ".repeat(ANCHO)), ...lineas],
        zonas: zonas.map(bajar),
        botones: botones.map(bajar),
    };
}

function dibujarPaneles(
    contenido: Contenido,
    { altos }: Disposicion,
    theme: Theme,
    borde: (texto: string) => string,
): Columna {
    const columna: Columna = { lineas: [], zonas: [], botones: [] };
    const t = textos();
    for (const [panel, filas] of altos) {
        if (columna.lineas.length > 0) {
            columna.lineas.push(...Array<string>(SEPARACION_FILAS).fill(" ".repeat(ANCHO)));
        }
        const { lineas, cuenta, ids = [], zonas = [] } = dibujarContenido(panel, contenido, filas - BORDES, theme);
        // La flecha dice hacia dónde se contrae.
        const titulo = theme.fg("accent", theme.bold(`${t.paneles[panel]} ▸`)) + (cuenta ?? "");
        const atajo = theme.fg("muted", nombreDeTecla(TECLAS[panel]));
        // Con el teclado, el borde lo dice.
        const suyo = contenido.foco?.panel === panel ? (texto: string) => theme.fg("accent", texto) : borde;
        const fila = columna.lineas.length;
        columna.lineas.push(...encuadrar(theme, suyo, titulo, atajo, lineas));
        const sitio = { col: 0, ancho: ANCHO };
        columna.zonas.push(
            { id: ZONAS[panel], fila, ...sitio, alto: lineas.length + BORDES, borde: "dentro" },
            // Con el marco por fuera de los bordes del panel.
            ...zonas.map((zona): Zona => ({ ...zona, fila: fila + 1 + zona.fila, ...sitio })),
        );
        columna.botones.push(
            { panel, fila, ...sitio, alto: 1 },
            ...ids.map((opcion, i): Boton => ({ panel, opcion, fila: fila + 1 + i, ...sitio, alto: 1 })),
        );
    }
    return columna;
}

interface Dibujo {
    lineas: Linea[];
    // Lo que sigue al título.
    cuenta?: string;
    // La opción de cada línea, si es una lista.
    ids?: string[];
    zonas?: ZonaDeEstado[];
}

function dibujarContenido(panel: Panel, contenido: Contenido, alto: number, theme: Theme): Dibujo {
    if (panel === "estado") {
        const opciones = DETALLES.map((detalle) => dibujarEstado(contenido.estado, detalle, theme));
        return opciones.find(({ lineas }) => lineas.length <= alto) ?? opciones.at(-1)!;
    }
    const lista = listaDe(panel, contenido, theme);
    if (!lista) {
        const { tareas } = contenido;
        return { lineas: dibujarTodos(tareas, alto, theme), cuenta: cuentaDeTodos(tareas, theme) };
    }
    const { foco, archivos } = contenido;
    const elegida = foco?.panel === panel ? vigente(lista, foco.opcion) : undefined;
    return {
        ...dibujarLista(lista, alto, elegida, theme),
        ...(panel === "cambios" && archivos?.length && { cuenta: theme.fg("muted", ` · ${archivos.length}`) }),
    };
}
