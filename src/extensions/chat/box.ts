import { stripTerminalSequences } from "@earendil-works/pi-tui";
import type { EditorComponent, TuiMouseEvent } from "@earendil-works/pi-tui";
import { wrapMethod } from "../../shared/wrap.ts";

// Columnas a cada lado: el borde y un espacio de aire.
export const SIDE = 2;
// Con menos, los lados quitarían demasiado sitio al texto.
const MIN_WIDTH = 20;

type Paint = (text: string) => string;

const isRule = (line: string | undefined) =>
    line !== undefined && stripTerminalSequences(line).startsWith("─");

// Cierra por los lados lo que el editor de Pi dibuja entre dos rayas, en
// `ancho - 2 * LADO` columnas. Debajo de la segunda van las sugerencias, sin
// caja. Devuelve undefined si no tiene esa forma: es un editor de otra
// extensión, con su propio dibujo.
export function fit(lines: readonly string[], border: Paint): string[] | undefined {
    // Desde el final: en el texto también puede haber una línea con rayas, pero
    // en las sugerencias no.
    const background = lines.findLastIndex(isRule);
    if (background <= 0 || !isRule(lines[0])) {
        return undefined;
    }
    return lines.map((line, i) => {
        if (i === 0) {
            return border("╭─") + line + border("─╮");
        }
        if (i === background) {
            return border("╰─") + line + border("─╯");
        }
        return i < background ? `${border("│")} ${line} ${border("│")}` : `  ${line}  `;
    });
}

// Pone al editor bordes completos. Devuelve cómo quitárselos.
export function setBox(editor: EditorComponent): () => void {
    let fitted = false;
    const removeDrawing = wrapMethod(editor, "render", (draw) => (width) => {
        const lines =
            width < MIN_WIDTH
                ? undefined
                : fit(draw(width - 2 * SIDE), (text) => editor.borderColor?.(text) ?? text);
        fitted = lines !== undefined;
        return lines ?? draw(width);
    });
    const removeMouse = wrapMethod(editor, "handleMouse", (handleEvent) => (event: TuiMouseEvent) =>
        handleEvent(
            fitted
                ? { ...event, x: Math.max(0, event.x - SIDE), width: event.width - 2 * SIDE }
                : event,
        ),
    );
    return () => {
        removeDrawing();
        removeMouse();
    };
}
