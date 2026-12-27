import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { INNER } from "./box.ts";
import type { Line } from "./box.ts";

// A row that can be chosen with a click or with the keyboard.
export interface Option {
    id: string;
    line: Line;
}

export interface List {
    half: readonly Option[];
    // Always in view, below those that scroll.
    down: readonly Option[];
    // What it says when there is nothing to choose.
    blank?: Line;
}

const all = ({ half, down }: List) => [...half, ...down];

export const rowsOf = (list: List) => all(list).length || 1;

/** The option `steps` away from the chosen one, without leaving the list. */
export function move(list: List, chosen: string | undefined, steps: number): string | undefined {
    const options = all(list);
    const current = options.findIndex(({ id }) => id === chosen);
    const index = current < 0 ? 0 : current + steps;
    return options[Math.max(0, Math.min(index, options.length - 1))]?.id;
}

/** The chosen one, or the first if it is gone. */
export function isCurrent(list: List, chosen: string | undefined): string | undefined {
    const options = all(list);
    return (options.find(({ id }) => id === chosen) ?? options[0])?.id;
}

/**
 * The options that fit in `height` rows, with the chosen one among them and highlighted.
 */
export function drawList(list: List, height: number, chosen: string | undefined, theme: Theme) {
    const { half, down, blank } = list;
    if (blank !== undefined && all(list).length === 0) {
        return { lines: [blank].slice(0, Math.max(0, height)), ids: [] };
    }
    const spot = Math.max(0, height - down.length);
    const index = half.findIndex(({ id }) => id === chosen);
    // The chosen one, in the middle while there are more on both sides.
    const from = Math.max(0, Math.min(index - Math.floor(spot / 2), half.length - spot));
    const visibleOnes = [...half.slice(from, from + spot), ...down].slice(0, Math.max(0, height));
    return {
        lines: visibleOnes.map(({ id, line }) =>
            id === chosen
                ? theme.bg("selectedBg", line + " ".repeat(Math.max(0, INNER - visibleWidth(line))))
                : line,
        ),
        ids: visibleOnes.map(({ id }) => id),
    };
}

/** A text on each side of the row; the left one already has to fit. */
export function onBothSides(left: Line, right: Line): Line {
    const gap = INNER - visibleWidth(left) - visibleWidth(right);
    return left + " ".repeat(Math.max(0, gap)) + right;
}
