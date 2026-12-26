import { visibleWidth } from "@earendil-works/pi-tui";

const segmenter = new Intl.Segmenter();
const TAB_CHAR = 4;

// One character of those the user sees, with what it takes in the terminal.
export interface Cell {
    // Positions in the line's text.
    from: number;
    upTo: number;
    // The column where it starts and how many it takes.
    x: number;
    width: number;
    text: string;
}

/**
 * Changes control characters into their picture (␛) and those that fake the order of the text
 * into �, so they do nothing in the terminal. It does not change the length, so positions stay
 * valid. Keeps tabs.
 */
export function showable(text: string) {
    return text.replace(/[\p{Cc}\p{Bidi_Control}]/gu, (c) => {
        const code = c.charCodeAt(0);
        if (c === "\t") return c;
        if (code < 0x20) return String.fromCharCode(0x2400 + code);
        return code === 0x7f ? "␡" : "�";
    });
}

export function cellsOf(text: string): Cell[] {
    let x = 0;
    return Array.from(segmenter.segment(showable(text)), ({ segment, index }) => {
        const width = segment === "\t" ? TAB_CHAR - (x % TAB_CHAR) : visibleWidth(segment);
        const cell = {
            from: index,
            upTo: index + segment.length,
            x,
            width,
            text: segment === "\t" ? " ".repeat(width) : segment,
        };
        x += width;
        return cell;
    });
}

/** The terminal column a position of the text falls in. */
export function columnOf(text: string, position: number) {
    const cells = cellsOf(text);
    const cell = cells.find(({ upTo }) => upTo > position);
    const lastOne = cells.at(-1);
    return cell ? cell.x : lastOne ? lastOne.x + lastOne.width : 0;
}

/** The position of the text at a column, or the end if it goes past. */
export function positionAt(text: string, x: number) {
    return cellsOf(text).find((cell) => cell.x + cell.width > x)?.from ?? text.length;
}
