import { mark } from "./transparency.ts";
import type { Cell } from "./transparency.ts";

// Below this width, the sides would take too much room from the content.
const MIN_WIDTH = 12;

// Columns the frame takes on each side.
export function frameSide(width: number) {
    return width < MIN_WIDTH ? 0 : 1;
}

// The border's rules: thin and stuck to the panel, on the side of each cell that faces inwards.
// A box-drawing rule (│ ─ ╭) runs through the middle of its cell, and a cell cannot be half the
// outside color and half the panel's: over a conversation with a colored background it left a
// dark ring.
export const RULE_UP = "▁";
export const RULE_DOWN = "▔";
export const RULE_LEFT = "▕";
export const RULE_RIGHT = "▏";

// How the lines of a framed block of `height` rows and `width` columns are composed: the
// corners let what is below show, the rules go over its background and the inside is opaque.
export function frameCells(height: number, width: number): Cell[][] {
    return Array.from({ length: height }, (_, row) =>
        Array.from({ length: width }, (_, col): Cell => {
            const endRow = row === 0 || row === height - 1;
            const endCol = col === 0 || col === width - 1;
            if (endRow && endCol) {
                return "outside";
            }
            return endRow || endCol ? "border" : "opaque";
        }),
    );
}

// A balloon's tail: it comes out of the top or bottom border, at that column.
export interface Tail {
    side: "up" | "down";
    col: number;
}

// The top and bottom rules of a block `width` columns wide.
export function frameRules(width: number, border: (text: string) => string, tail?: Tail) {
    const rule = (side: Tail["side"], stroke: string, tip: string) => {
        if (tail?.side !== side) {
            return ` ${border(stroke.repeat(width - 2))} `;
        }
        const before = Math.max(0, Math.min(tail.col - 1, width - 3));
        return ` ${border(stroke.repeat(before) + tip + stroke.repeat(width - 3 - before))} `;
    };
    return { up: rule("up", RULE_UP, "▲"), down: rule("down", RULE_DOWN, "▼") };
}

// Surrounds the lines with a thin border stuck to them. Each must measure `width - 2 *
// frameSide(width)`. Always adds a row above and another below, empty if there is no room for
// the border. Marks them so that, outside the rules, what is below is seen
// (src/shared/transparency.ts). With `tail`, the border points with it to who is speaking.
export function frameLines(
    lines: readonly string[],
    width: number,
    border: (text: string) => string,
    tail?: Tail,
) {
    if (frameSide(width) === 0) {
        const blank = " ".repeat(width);
        return [blank, ...lines, blank];
    }
    const { up, down } = frameRules(width, border, tail);
    const framed = [
        up,
        ...lines.map((line) => border(RULE_LEFT) + line + border(RULE_RIGHT)),
        down,
    ];
    mark(framed, frameCells(framed.length, width));
    return framed;
}
