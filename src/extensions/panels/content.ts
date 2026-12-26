import { stripVTControlCharacters } from "node:util";
import { CURSOR_MARKER } from "@earendil-works/pi-tui";

export interface Row {
    text: string;
    // Línea del menú de Pi de la que sale, para llevarle el ratón.
    origin?: number;
    chosen?: true;
}

const SELECTION = /^( {0,3})[→›] /;

const visibleText = (line: string) =>
    stripVTControlCharacters(line.replace(/\x1b_[^\x07]*\x07/g, "")).trimEnd();

// Adapta las líneas de un menú de Pi al panel: sin las rayas que lo separaban
// de la conversación ni líneas vacías de más, y con la fila elegida marcada en
// vez de con su flecha.
export function adapt(lines: readonly string[]): Row[] {
    const visibleOnes = lines.map(visibleText);
    const chosen = findChosen(visibleOnes);
    const rows: Row[] = [];
    let pending = false;
    visibleOnes.forEach((visible, origin) => {
        if (/^─*$/.test(visible) && !lines[origin]!.includes(CURSOR_MARKER)) {
            pending = rows.length > 0;
            return;
        }
        if (pending) {
            rows.push({ text: "" });
            pending = false;
        }
        const text = lines[origin]!;
        rows.push(
            origin === chosen
                ? { text: text.replace(/[→›]/, " "), origin, chosen: true }
                : { text, origin },
        );
    });
    return rows;
}

// La flecha con menos sangría y, si hay varias, la última: el texto que
// acompaña a una lista va delante de ella y podría empezar igual.
function findChosen(visibleOnes: string[]) {
    let chosen: number | undefined;
    let indentation = Infinity;
    visibleOnes.forEach((visible, index) => {
        const foundOne = SELECTION.exec(visible)?.[1]?.length;
        if (foundOne !== undefined && foundOne <= indentation) {
            chosen = index;
            indentation = foundOne;
        }
    });
    return chosen;
}

// Las filas que caben, alrededor de la elegida o del cursor. `antes` y
// `despues` son las que quedan fuera, contando la que ocupa cada aviso.
export function windowInfo(rows: Row[], height: number) {
    if (rows.length <= height) {
        return { rows, before: 0, after: 0 };
    }
    const chosen = rows.findIndex((row) => row.chosen);
    const cursor = rows.findIndex(({ text }) => text.includes(CURSOR_MARKER));
    const middle = Math.max(0, chosen === -1 ? cursor : chosen);
    const start = Math.max(0, Math.min(middle - Math.floor(height / 2), rows.length - height));
    const end = start + height;
    // Con menos de tres filas un aviso taparía la elegida.
    const before = start > 0 && height >= 3 ? start + 1 : 0;
    const after = end < rows.length && height >= 3 ? rows.length - end + 1 : 0;
    return {
        rows: rows.slice(start + (before ? 1 : 0), end - (after ? 1 : 0)),
        before,
        after,
    };
}
