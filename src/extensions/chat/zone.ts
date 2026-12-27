import { MINI_WIDTH } from "../../shared/pet.ts";
import { OBJECT_WIDTH } from "../../shared/null/poses.ts";

// null in miniature takes the left of the bottom area: its first rows next to the chat and the
// last next to the footer.
export const ROWS_BESIDE_CHAT = 3;
// The column where it starts, and those that separate the rest from the left edge.
export const MINI_COL = 1;
const MARGIN = 2;
const INDENT = MINI_COL + MINI_WIDTH + MARGIN;
// With fewer columns, the chat needs them all. It is what is left in a 110-column terminal with
// a `sidebar` panel and its bar.
const MIN_COLUMNS = 55;

// `object` is the extra columns taken by what null carries while the agent works.
export function indentFor(width: number, obj = 0) {
    return width < MIN_COLUMNS ? 0 : INDENT + obj;
}

// The object is only drawn if the chat keeps its usual room.
export function objectFits(width: number) {
    return width >= MIN_COLUMNS + OBJECT_WIDTH;
}

// Shifts the lines to the right and puts in the gap the rows of `drawing`, already painted,
// with the first next to line `from`. Without a drawing (null is out), the gap stays empty.
export function withNull(
    lines: readonly string[],
    drawing: readonly string[],
    from: number,
    indentation: number,
): string[] {
    const before = " ".repeat(MINI_COL);
    const after = " ".repeat(MARGIN);
    return lines.map((line, i) => {
        const row = drawing[i - from];
        return (row === undefined ? " ".repeat(indentation) : before + row + after) + line;
    });
}
