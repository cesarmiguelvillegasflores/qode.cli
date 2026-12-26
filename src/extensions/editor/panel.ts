import type { Component, Focusable, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { visibleWidth } from "@earendil-works/pi-tui";
import type { Editor } from "../../shared/editor/editor.ts";
import { enmarcar, ladoDelMarco } from "../../shared/frame.ts";

export const ANCHO_EDITOR = 120;

const MARGEN = 2;
// Los dos bordes, el pie y su separación.
const FILAS_FIJAS = 4;
// Parte de la terminal que ocupa.
const ALTO = 0.85;

export interface Opciones {
    editor: Editor;
    filasTerminal: () => number;
    borde: (texto: string) => string;
}

// El editor en un panel propio, centrado sobre la conversación.
export class Panel implements Component, Focusable {
    private readonly opciones: Opciones;
    // La primera columna del texto en el último dibujo.
    private desde = 0;

    constructor(opciones: Opciones) {
        this.opciones = opciones;
    }

    get focused() {
        return this.opciones.editor.focused;
    }

    set focused(valor: boolean) {
        this.opciones.editor.focused = valor;
    }

    invalidate() {
        this.opciones.editor.invalidate();
    }

    handleInput(datos: string) {
        this.opciones.editor.handleInput(datos);
    }

    handleMouse(evento: TuiMouseEvent): TuiMouseEventResult | undefined {
        const { editor } = this.opciones;
        const x = evento.x - this.desde;
        if (evento.type === "click" && evento.button === "left" && evento.y === evento.height - 2) {
            editor.pulsarPie(x);
            return { handled: true };
        }
        return editor.handleMouse({ ...evento, x, y: evento.y - 1 });
    }

    render(anchoTotal: number) {
        const { editor, filasTerminal, borde } = this.opciones;
        const lado = ladoDelMarco(anchoTotal);
        const dentro = anchoTotal - 2 * lado;
        const margen = Math.min(MARGEN, Math.floor(dentro / 4));
        const interior = Math.max(1, dentro - 2 * margen);
        const linea = (texto = "") =>
            " ".repeat(margen) + texto + " ".repeat(Math.max(0, dentro - margen - visibleWidth(texto)));
        this.desde = lado + margen;
        const alto = Math.floor(filasTerminal() * ALTO) - FILAS_FIJAS;
        return enmarcar(
            [...editor.dibujar(interior, alto).map(linea), linea(), linea(editor.dibujarPie(interior))],
            anchoTotal,
            borde,
        );
    }
}
