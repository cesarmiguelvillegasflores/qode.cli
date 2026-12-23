import { readFileSync } from "node:fs";
import type { Theme } from "@earendil-works/pi-coding-agent";
import {
    backgroundAnsi,
    compositeTuiLine,
    foregroundAnsi,
    mixColors,
    parseColor,
    rgbColor,
    sliceByColumn,
    stripTerminalSequences,
    visibleWidth,
} from "@earendil-works/pi-tui";
import type { Color, Component, TUI } from "@earendil-works/pi-tui";
import { fondoDeTema } from "./tema.ts";

// Mientras un panel (el menú de comandos, el de atajos) está abierto, tapa lo
// de detrás con un velo: un fondo oscuro y opaco y el texto en un solo color
// apagado, para que el panel resalte. Los overlays de Pi son opacos y no
// tienen fondo propio, así que se cambia cómo la TUI compone la pantalla:
// primero lo dibuja todo como siempre, después pinta con el velo cada fila
// visible y vuelve a poner encima el panel, intacto.

// Las secuencias ANSI del velo.
export interface Velo {
    fondo: string;
    letra: string;
}

const NEGRO = rgbColor(0, 0, 0);
const BLANCO = rgbColor(255, 255, 255);
const REINICIO = "\x1b[0m";
const ESTILO = /\x1b\[[0-9;:]*m/g;
// Las líneas con imágenes se dejan como están, igual que hace Pi.
const IMAGEN = ["\x1b_G", "\x1b]1337;File="];
// Las esquinas del panel: lo que queda fuera de su curva lleva el velo.
const ESQUINAS = new Set(["╭", "╮", "╰", "╯"]);

const fondosDePagina = new Map<string, Color | undefined>();

// El fondo para el que está hecho el tema (`export.pageBg`), si lo dice su
// archivo. Los de qode lo dicen; el tema `system` usa el de la terminal.
function fondoDePagina(theme: Theme): Color | undefined {
    const ruta = theme.sourcePath;
    if (!ruta) {
        return undefined;
    }
    if (!fondosDePagina.has(ruta)) {
        let fondo: Color | undefined;
        try {
            const hex = fondoDeTema(JSON.parse(readFileSync(ruta, "utf8")));
            fondo = hex ? parseColor(hex) : undefined;
        } catch {
            fondo = undefined;
        }
        fondosDePagina.set(ruta, fondo);
    }
    return fondosDePagina.get(ruta);
}

// Más oscuro que el fondo del tema, o casi negro si no se sabe; en un tema
// claro, un gris claro. El texto, entre su color y el del velo.
export function veloDeTema(theme: Theme): Velo {
    const claro = theme.appearance === "light";
    const pagina = fondoDePagina(theme);
    const fondo = pagina
        ? mixColors(pagina, NEGRO, claro ? 0.15 : 0.45, "srgb")
        : claro
          ? mixColors(BLANCO, NEGRO, 0.15, "srgb")
          : mixColors(theme.colors.text, NEGRO, 0.93, "srgb");
    const letra = mixColors(theme.colors.text, fondo, 0.7, "srgb");
    const modo = theme.getColorMode();
    return { fondo: backgroundAnsi(fondo, modo), letra: foregroundAnsi(letra, modo) };
}

// La línea sin sus colores, con el velo, y hasta el borde de la pantalla para
// que el fondo la cubra entera.
export function velarLinea(linea: string, ancho: number, velo: Velo) {
    if (IMAGEN.some((prefijo) => linea.includes(prefijo))) {
        return linea;
    }
    const texto = stripTerminalSequences(linea);
    const relleno = " ".repeat(Math.max(0, ancho - visibleWidth(texto)));
    return velo.fondo + velo.letra + texto + relleno + REINICIO;
}

// El texto con el fondo del velo, aunque tenga reinicios dentro.
function conFondo(texto: string, velo: Velo) {
    return velo.fondo + texto.replace(ESTILO, (estilo) => estilo + velo.fondo);
}

export interface Rectangulo {
    row: number;
    col: number;
    width: number;
    height: number;
}

// `lineas` es lo que la TUI ya compuso; las `alto` últimas son la pantalla, y
// `panel` está en filas de la pantalla. Las de antes (lo desplazado) no se
// tocan: cambiarlas obligaría a Pi a redibujarlo todo.
export function velarPantalla(
    lineas: string[],
    ancho: number,
    alto: number,
    panel: Rectangulo,
    velo: Velo,
) {
    const inicio = Math.max(0, lineas.length - alto);
    return lineas.map((linea, i) => {
        if (i < inicio) {
            return linea;
        }
        let velada = velarLinea(linea, ancho, velo);
        const fila = i - inicio - panel.row;
        if (fila < 0 || fila >= panel.height) {
            return velada;
        }
        const encima = sliceByColumn(linea, panel.col, panel.width, true);
        velada = compositeTuiLine(velada, encima, panel.col, panel.width, ancho);
        if (fila === 0 || fila === panel.height - 1) {
            for (const col of [panel.col, panel.col + panel.width - 1]) {
                const celda = sliceByColumn(linea, col, 1, true);
                if (ESQUINAS.has(stripTerminalSequences(celda))) {
                    velada = compositeTuiLine(velada, conFondo(celda, velo), col, 1, ancho);
                }
            }
        }
        return velada;
    });
}

type Componer = (lineas: string[], ancho: number, alto: number) => string[];

// Lo que usa de la TUI de Pi, que no está en su tipo público. Revisarlo al
// actualizar Pi.
interface TuiConCapas {
    compositeOverlays: Componer;
    overlayStack: { component: Component }[];
    renderedOverlayLayouts?: ({ entry: { component: Component } } & Rectangulo)[];
}

// Se quita sola en cuanto el panel deja de estar entre los overlays de Pi.
// Los colores se leen en cada fotograma, por si cambia el tema.
export function atenuarDetras(tui: TUI, panel: Component, theme: Theme) {
    const capas = tui as unknown as TuiConCapas;
    if (typeof capas.compositeOverlays !== "function" || !Array.isArray(capas.overlayStack)) {
        return;
    }
    const propia = Object.hasOwn(capas, "compositeOverlays");
    const original = capas.compositeOverlays;

    const atenuada: Componer = function (this: TuiConCapas, lineas, ancho, alto) {
        const resultado = original.call(this, lineas, ancho, alto);
        if (!this.overlayStack.some((entrada) => entrada.component === panel)) {
            // Si otro panel la envolvió después, se queda de paso hasta que
            // ese se quite.
            if (capas.compositeOverlays === atenuada) {
                if (propia) {
                    capas.compositeOverlays = original;
                } else {
                    delete (capas as Partial<TuiConCapas>).compositeOverlays;
                }
            }
            return resultado;
        }
        const rectangulo = this.renderedOverlayLayouts?.find(({ entry }) => entry.component === panel);
        return rectangulo
            ? velarPantalla(resultado, ancho, alto, rectangulo, veloDeTema(theme))
            : resultado;
    };
    capas.compositeOverlays = atenuada;
}
