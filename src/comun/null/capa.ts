import { visibleWidth } from "@earendil-works/pi-tui";
import type {
    Component,
    OverlayHandle,
    OverlayOptions,
    TUI,
    TuiMouseEvent,
    TuiMouseEventResult,
} from "@earendil-works/pi-tui";
import type { Punto } from "./movimiento.ts";

// Unos 20 fotogramas por segundo, solo mientras null está en escena.
export const FOTOGRAMA = 50;
// Y unos 60 mientras viaja, lo más que Pi dibuja.
export const FOTOGRAMA_VIAJE = 16;

// Un overlay sin foco cuyas líneas y posición cambian en cada fotograma: Pi
// guarda las opciones por referencia, así que basta con cambiarlas.
export interface Capa {
    opciones: OverlayOptions;
    handle: OverlayHandle;
    lineas: string[];
}

type Raton = (evento: TuiMouseEvent) => TuiMouseEventResult | undefined;

export function abrirCapa(tui: TUI, oculta = false, raton?: Raton, visible?: () => boolean): Capa {
    const opciones: OverlayOptions = { row: 0, col: 0, width: 1, nonCapturing: true, ...(visible && { visible }) };
    const capa = { opciones, lineas: [] as string[] } as Capa;
    const componente: Component = {
        render: () => capa.lineas,
        invalidate() {},
        ...(raton && { handleMouse: raton }),
    };
    capa.handle = tui.showOverlay(componente, opciones);
    capa.handle.setHidden(oculta);
    return capa;
}

export function mover(capa: Capa, punto: Punto, lineas: string[]) {
    capa.opciones.row = punto.fila;
    capa.opciones.col = punto.col;
    capa.opciones.width = Math.max(1, ...lineas.map(visibleWidth));
    capa.lineas = lineas;
}
