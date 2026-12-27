import { stripVTControlCharacters } from "node:util";
import { CURSOR_MARKER } from "@earendil-works/pi-tui";

export interface Row {
    text: string;
    // The line of pi's menu it comes from, to take the mouse there.
    origin?: number;
    chosen?: true;
}

const SELECTION = /^( {0,3})[→›] /;

const visibleText = (line: string) =>
    stripVTControlCharacters(line.replace(/\x1b_[^\x07]*\x07/g, "")).trimEnd();

// Adapts the lines of a pi menu to the panel: without the rules that separated it from the
// conversation or extra empty lines, and with the chosen row highlighted instead of with its
// arrow.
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

// The arrow with the least indentation and, if there are several, the last: the text that goes
// with a list comes before it and could start the same.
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

// The rows that fit, around the chosen one or the cursor. `before` and `after` are those left
// out, counting the one each notice takes.
export function windowInfo(rows: Row[], height: number) {
    if (rows.length <= height) {
        return { rows, before: 0, after: 0 };
    }
    const chosen = rows.findIndex((row) => row.chosen);
    const cursor = rows.findIndex(({ text }) => text.includes(CURSOR_MARKER));
    const middle = Math.max(0, chosen === -1 ? cursor : chosen);
    const start = Math.max(0, Math.min(middle - Math.floor(height / 2), rows.length - height));
    const end = start + height;
    // With fewer than three rows a notice would cover the chosen one.
    const before = start > 0 && height >= 3 ? start + 1 : 0;
    const after = end < rows.length && height >= 3 ? rows.length - end + 1 : 0;
    return {
        rows: rows.slice(start + (before ? 1 : 0), end - (after ? 1 : 0)),
        before,
        after,
    };
}
