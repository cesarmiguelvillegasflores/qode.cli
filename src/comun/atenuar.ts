import { compositeTuiLine, sliceByColumn } from "@earendil-works/pi-tui";
import type { Component, TUI } from "@earendil-works/pi-tui";

// Atenúa lo que hay detrás de un panel (el menú de comandos, el de atajos)
// para que resalte. Los overlays de Pi son opacos y no tienen fondo propio,
// así que se cambia cómo la TUI compone la pantalla mientras el panel está
// abierto: primero lo dibuja todo como siempre, después pone en tenue (SGR 2)
// cada fila visible y vuelve a poner encima el panel, intacto.

const TENUE = "\x1b[2m";
// Las secuencias de estilo: tras cada una se repite el tenue, porque los
// reinicios de Pi y de los temas (0, 22) lo quitarían.
const ESTILO = /\x1b\[[0-9;:]*m/g;
// Las líneas con imágenes se dejan como están, igual que hace Pi.
const IMAGEN = ["\x1b_G", "\x1b]1337;File="];

export interface Rectangulo {
    row: number;
    col: number;
    width: number;
    height: number;
}

export function atenuarLinea(linea: string) {
    if (linea === "" || IMAGEN.some((prefijo) => linea.includes(prefijo))) {
        return linea;
    }
    return TENUE + linea.replace(ESTILO, (estilo) => estilo + TENUE);
}

// `lineas` es lo que la TUI ya compuso; las `alto` últimas son la pantalla, y
// `panel` está en filas de la pantalla. Las de antes (lo desplazado) no se
// tocan: cambiarlas obligaría a Pi a redibujarlo todo.
export function atenuarPantalla(lineas: string[], ancho: number, alto: number, panel: Rectangulo) {
    const inicio = Math.max(0, lineas.length - alto);
    return lineas.map((linea, i) => {
        if (i < inicio) {
            return linea;
        }
        const tenue = atenuarLinea(linea);
        const fila = i - inicio - panel.row;
        if (fila < 0 || fila >= panel.height) {
            return tenue;
        }
        const encima = sliceByColumn(linea, panel.col, panel.width, true);
        return compositeTuiLine(tenue, encima, panel.col, panel.width, ancho);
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
export function atenuarDetras(tui: TUI, panel: Component) {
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
        return rectangulo ? atenuarPantalla(resultado, ancho, alto, rectangulo) : resultado;
    };
    capas.compositeOverlays = atenuada;
}
