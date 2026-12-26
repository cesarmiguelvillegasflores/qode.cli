import type { Theme, ThemeColor } from "@earendil-works/pi-coding-agent";
import { CURSOR_MARKER } from "@earendil-works/pi-tui";
import { cellsOf, showable } from "./cells.ts";

export interface PaintedLine {
    theme: Theme;
    text: string;
    // La misma ya coloreada, si lo está.
    colored: string | undefined;
    // De lo que no tiene color propio.
    color?: ThemeColor;
    // De lo que no está seleccionado.
    background?: Parameters<Theme["bg"]>[0] | undefined;
    // Lo seleccionado, en posiciones del texto; `hasta` no entra.
    picked: { from: number; upTo: number };
    cursor: number | undefined;
    // La primera columna que se ve, y cuántas.
    left: number;
    width: number;
}

/** Lo que se ve de una línea, con sus colores, la selección y el cursor. */
export function paintLine(line: PaintedLine) {
    const { theme, text, colored, color = "text", background, picked, cursor, left, width } = line;
    const styleAt = readStyles(colored, showable(text));

    const cells = cellsOf(text);
    const lastOne = cells.at(-1);
    // Una más para el cursor al final y para ver seleccionado el salto de línea.
    const x = lastOne ? lastOne.x + lastOne.width : 0;
    cells.push({ from: text.length, upTo: text.length + 1, x, width: 1, text: " " });

    let output = "";
    let span = "";
    let current = { style: "", picked: false };
    const close = () => {
        if (span !== "") {
            const painted = current.style === "" ? theme.fg(color, span) : `${current.style}${span}\x1b[22;23;24;39m`;
            const underneath = current.picked ? "selectedBg" : background;
            output += underneath ? theme.bg(underneath, painted) : painted;
            span = "";
        }
    };
    for (const cell of cells) {
        const from = cell.x - left;
        if (from + cell.width <= 0) {
            continue;
        }
        if (from >= width) {
            break;
        }
        // Un carácter ancho cortado por un lado no se puede dibujar a medias.
        const visibleOnes = Math.min(width, from + cell.width) - Math.max(0, from);
        const letter = visibleOnes === cell.width ? cell.text : " ".repeat(visibleOnes);
        const style = styleAt(cell.from);
        const inside = cell.from >= picked.from && cell.from < picked.upTo;
        if (style !== current.style || inside !== current.picked) {
            close();
            current = { style, picked: inside };
        }
        if (cell.from === cursor) {
            close();
            output += `${CURSOR_MARKER}\x1b[7m${letter}\x1b[27m`;
        } else {
            span += letter;
        }
    }
    close();
    return output;
}

// El estilo que tiene cada posición de una línea coloreada. Sin color si no es ese
// texto, por si el que colorea lo cambió.
function readStyles(colored: string | undefined, text: string): (position: number) => string {
    if (colored === undefined) {
        return () => "";
    }
    const changes: { from: number; style: string }[] = [];
    let wasRead = "";
    const activeItems = new Map<string, string>();
    for (const [chunk, code] of colored.matchAll(/\x1b\[([\d;]*)m|[^\x1b]+/g)) {
        if (code === undefined) {
            wasRead += chunk;
            continue;
        }
        const firstOne = Number(code.split(";")[0]);
        if (firstOne === 0) {
            activeItems.clear();
        } else if (firstOne === 39 || firstOne === 22 || firstOne === 23 || firstOne === 24) {
            activeItems.delete(firstOne === 22 ? "1" : firstOne === 23 ? "3" : firstOne === 24 ? "4" : "color");
        } else {
            activeItems.set(firstOne < 10 ? String(firstOne === 2 ? 1 : firstOne) : "color", chunk);
        }
        changes.push({ from: wasRead.length, style: [...activeItems.values()].join("") });
    }
    if (wasRead !== text) {
        return () => "";
    }
    return (position) => changes.findLast(({ from }) => from <= position)?.style ?? "";
}
