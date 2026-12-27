import type { Theme, ThemeColor } from "@earendil-works/pi-coding-agent";
import { CURSOR_MARKER } from "@earendil-works/pi-tui";
import { cellsOf, showable } from "./cells.ts";

export interface PaintedLine {
    theme: Theme;
    text: string;
    // The same already colored, if it is.
    colored: string | undefined;
    // For what has no color of its own.
    color?: ThemeColor;
    // For what is not selected.
    background?: Parameters<Theme["bg"]>[0] | undefined;
    // What is selected, in positions of the text; `to` is not included.
    picked: { from: number; upTo: number };
    cursor: number | undefined;
    // The first column in view, and how many.
    left: number;
    width: number;
}

/** What is seen of a line, with its colors, the selection and the cursor. */
export function paintLine(line: PaintedLine) {
    const { theme, text, colored, color = "text", background, picked, cursor, left, width } = line;
    const styleAt = readStyles(colored, showable(text));

    const cells = cellsOf(text);
    const lastOne = cells.at(-1);
    // One more for the cursor at the end and to see the line break selected.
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
        // A wide character cut on one side cannot be drawn halfway.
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

// The style each position of a colored line has. Without color if it is not that text, in case
// the one coloring changed it.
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
